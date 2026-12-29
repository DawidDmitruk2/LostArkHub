/**
 * Sign in with Discord (OAuth2 authorization-code flow).
 *
 *   GET /api/auth/discord/start     -> redirects to Discord with a random `state` (also kept in a short-lived cookie)
 *   GET /api/auth/discord/callback  -> checks `state`, swaps the code for a token server-side, reads the user,
 *                                      starts a normal session and sends the browser to /auth/callback
 *
 * Needs DISCORD_CLIENT_ID (public, a var) and DISCORD_CLIENT_SECRET (a secret). The redirect URL registered in the
 * Discord developer portal must be exactly <site origin>/api/auth/discord/callback.
 * Discord accounts get their own user id (`discord:<id>`), so their data is separate from a Google account's.
 */
import { AuthError } from "./google.ts";
import { CALLBACK_PATH, isSecure, randomId, sessionHeaders, type Env, type KV, type Session } from "./api.ts";
import { takeOverGuests } from "./discordBot.ts";
import type { GoogleUser } from "./google";

const STATE_COOKIE = "lah_dstate";
const AUTHORIZE = "https://discord.com/oauth2/authorize";
const TOKEN = "https://discord.com/api/oauth2/token";
const ME = "https://discord.com/api/users/@me";

export type DiscordEnv = Env & { LAH_KV: KV; DISCORD_CLIENT_ID: string; DISCORD_CLIENT_SECRET: string };

export const discordConfigured = (env: Env): env is DiscordEnv => !!env.LAH_KV && !!env.DISCORD_CLIENT_ID && !!env.DISCORD_CLIENT_SECRET;

const redirectUri = (req: Request) => new URL("/api/auth/discord/callback", req.url).toString();

function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=") || null;
  }
  return null;
}

const stateCookie = (value: string, maxAge: number, secure: boolean) =>
  `${STATE_COOKIE}=${value}; Path=/api/auth/discord; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;

/** Back to the app, with an error for the sign-in button to show when something went wrong. */
function backToApp(req: Request, error?: string, extra?: Headers): Response {
  const url = new URL(CALLBACK_PATH, req.url);
  url.hash = new URLSearchParams({ provider: "discord", ...(error ? { error } : {}) }).toString();
  const headers = extra ?? new Headers();
  headers.set("location", url.toString());
  headers.set("cache-control", "no-store");
  headers.append("set-cookie", stateCookie("", 0, isSecure(req)));
  return new Response(null, { status: 302, headers });
}

export function handleDiscordStart(req: Request, env: Env, deps: { newId?: () => string } = {}): Response {
  if (!discordConfigured(env)) return backToApp(req, "Discord sign-in isn't set up on this server");
  const state = (deps.newId ?? randomId)();
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: "identify email",
    state,
    prompt: "none",
  }).toString();
  return new Response(null, {
    status: 302,
    headers: { location: url.toString(), "set-cookie": stateCookie(state, 600, isSecure(req)), "cache-control": "no-store" },
  });
}

interface DiscordMe {
  id?: string;
  username?: string;
  global_name?: string | null;
  avatar?: string | null;
  email?: string | null;
  verified?: boolean;
}

export async function handleDiscordCallback(
  req: Request,
  env: Env,
  deps: { fetch?: typeof fetch; newId?: () => string; now?: () => number } = {},
): Promise<Response> {
  if (!discordConfigured(env)) return backToApp(req, "Discord sign-in isn't set up on this server");
  const params = new URL(req.url).searchParams;
  if (params.get("error")) return backToApp(req, params.get("error") === "access_denied" ? undefined : "Discord sign-in was cancelled");
  const code = params.get("code");
  const state = params.get("state");
  const expected = readCookie(req, STATE_COOKIE);
  if (!code || !state || !expected || state !== expected) return backToApp(req, "Sign-in expired, please try again");

  const f = deps.fetch ?? fetch;
  try {
    const tokenRes = await f(TOKEN, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri(req),
        client_id: env.DISCORD_CLIENT_ID,
        client_secret: env.DISCORD_CLIENT_SECRET,
      }),
    });
    const token = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
    if (!tokenRes.ok || !token.access_token) return backToApp(req, "Discord sign-in failed");

    const meRes = await f(ME, { headers: { authorization: `Bearer ${token.access_token}` } });
    const me = (await meRes.json().catch(() => ({}))) as DiscordMe;
    if (!meRes.ok || !me.id || !/^\d+$/.test(me.id)) return backToApp(req, "Couldn't read your Discord account");

    const user: GoogleUser = {
      sub: `discord:${me.id}`,
      name: me.global_name || me.username || "Discord user",
      email: me.email ?? "",
      emailVerified: me.verified === true,
      picture: me.avatar && /^[\w]+$/.test(me.avatar) ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=128` : "",
    };
    const id = (deps.newId ?? randomId)();
    const session: Session = { user, created: deps.now?.() ?? Date.now() };
    const headers = await sessionHeaders(env, id, session, req);
    await takeOverGuests(env, user.sub);
    return backToApp(req, undefined, headers);
  } catch (e) {
    return backToApp(req, e instanceof AuthError ? e.message : "Discord sign-in failed");
  }
}
