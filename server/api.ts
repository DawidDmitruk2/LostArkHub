/**
 * Request handlers for sign-in, session and user data, used by the Worker (server/worker.ts),
 * the Pages Functions in functions/api/ and the tests. Storage is env.LAH_KV; the Worker keeps user data in D1 behind it (userDb.ts).
 */
import { AuthError, verifyGoogleIdToken, type GoogleUser, type KeyFetcher } from "./google.ts";
import { forgetRosterPosts, takeOverGuests } from "./discordBot.ts";
import { stopAllShares } from "./share.ts";
import { underDailyLimit, type D1 } from "./userDb.ts";

export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  LAH_KV?: KV;
  /** D1 database for user data and daily limits. */
  DB?: D1;
  GOOGLE_CLIENT_ID?: string;
  /** Comma-separated Google account emails allowed to edit site-wide content (the TL;DR page). */
  ADMIN_EMAILS?: string;
  /** Discord OAuth app (sign in with Discord). The client id is public; the secret must be set as a secret. */
  DISCORD_CLIENT_ID?: string;
  DISCORD_CLIENT_SECRET?: string;
}

export interface Deps {
  /** Called after an account's data was saved. */
  onSave?: (sub: string, data: Record<string, unknown>) => void;
  getKeys?: KeyFetcher;
  now?: () => number;
  newId?: () => string;
}

export const COOKIE = "lah_session";
/** Short-lived cookie holding `${state}.${nonce}` while the user is on Google's sign-in page. */
export const OAUTH_COOKIE = "lah_oauth";
export const CALLBACK_PATH = "/auth/callback";
const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days
export const MAX_DATA_BYTES = 128 * 1024;
const SYNC_FIELDS = ["planner", "builds", "groups", "notepad", "friendNames", "savedLogs", "transfer", "rosterCard"] as const;

export type PublicUser = Pick<GoogleUser, "name" | "email" | "picture">;
export interface Session {
  user: GoogleUser;
  created: number;
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

const publicUser = (u: GoogleUser): PublicUser => ({ name: u.name, email: u.email, picture: u.picture });

function sessionCookie(id: string, maxAge: number, secure: boolean) {
  return `${COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=") || null;
  }
  return null;
}

export const isSecure = (req: Request) => new URL(req.url).protocol === "https:";

/** Blocks cross-site writes: browsers always send Origin on POST/PUT/DELETE. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  return !!origin && origin === new URL(req.url).origin;
}

/** Sessions and user data need KV plus at least one sign-in provider (Google and/or Discord). */
export type ReadyEnv = Env & { LAH_KV: KV };

const hasDiscord = (env: Env) => !!env.DISCORD_CLIENT_ID && !!env.DISCORD_CLIENT_SECRET;

export function configured(env: Env): env is ReadyEnv {
  return !!env.LAH_KV && (!!env.GOOGLE_CLIENT_ID || hasDiscord(env));
}

const googleReady = (env: Env): env is ReadyEnv & { GOOGLE_CLIENT_ID: string } => !!env.LAH_KV && !!env.GOOGLE_CLIENT_ID;

/** Store a new session and return headers that set its cookie (used by every sign-in provider). Throws an AuthError over the daily limit. */
export async function sessionHeaders(env: ReadyEnv, id: string, session: Session, req: Request): Promise<Headers> {
  if (!(await underDailyLimit(env, "signin", session.user.sub))) throw new AuthError("Too many sign-ins today. Please try again tomorrow.");
  await env.LAH_KV.put(`session:${id}`, JSON.stringify(session), { expirationTtl: SESSION_TTL });
  await rememberSession(env, session.user.sub, id);
  const headers = new Headers({ "cache-control": "no-store" });
  headers.append("set-cookie", sessionCookie(id, SESSION_TTL, isSecure(req)));
  return headers;
}

/** How many sign-ins per account are remembered, so deleting the account can end them all. */
const MAX_SESSIONS = 20;

async function sessionIds(env: ReadyEnv, sub: string): Promise<string[]> {
  try {
    const list = JSON.parse((await env.LAH_KV.get(`sessions:${sub}`)) ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** sessions:<sub> lists the account's recent session ids; it expires with the newest session. */
async function rememberSession(env: ReadyEnv, sub: string, id: string) {
  const ids = [...(await sessionIds(env, sub)).filter((x) => x !== id), id].slice(-MAX_SESSIONS);
  await env.LAH_KV.put(`sessions:${sub}`, JSON.stringify(ids), { expirationTtl: SESSION_TTL });
}

export const randomId = () => {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
};

export async function getSession(req: Request, env: ReadyEnv): Promise<{ id: string; session: Session } | null> {
  const id = readCookie(req, COOKIE);
  if (!id || !/^[0-9a-f]{64}$/.test(id)) return null;
  const raw = await env.LAH_KV.get(`session:${id}`);
  if (!raw) return null;
  try {
    return { id, session: JSON.parse(raw) as Session };
  } catch {
    return null;
  }
}

const authConfig = (env: Env) => ({
  enabled: configured(env),
  googleClientId: googleReady(env) ? env.GOOGLE_CLIENT_ID : null,
  discord: !!env.LAH_KV && hasDiscord(env),
});

/** GET /api/auth/config: tells the client whether sign-in is available. */
export const handleConfig = (env: Env): Response => json(authConfig(env));

/**
 * GET /api/auth/google/start: sends the browser to Google's sign-in page (full-page redirect, no popup).
 * Google returns to /auth/callback with an ID token in the URL fragment, which the app posts to /api/auth/google.
 */
export function handleLoginStart(req: Request, env: Env, deps: Deps = {}): Response {
  if (!googleReady(env)) return json({ error: "Google sign-in is not configured" }, 503);
  const newId = deps.newId ?? randomId;
  const state = newId();
  const nonce = newId();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: new URL(CALLBACK_PATH, req.url).toString(),
    response_type: "id_token",
    scope: "openid email profile",
    nonce,
    state,
    prompt: "select_account",
  }).toString();
  const cookie = `${OAUTH_COOKIE}=${state}.${nonce}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${isSecure(req) ? "; Secure" : ""}`;
  return new Response(null, { status: 302, headers: { location: url.toString(), "set-cookie": cookie, "cache-control": "no-store" } });
}

/**
 * POST /api/auth/google  { credential, state? }: verifies a Google ID token and starts a session.
 * With `state` (redirect sign-in) the state and nonce must match the cookie set by /api/auth/google/start.
 */
export async function handleLogin(req: Request, env: Env, deps: Deps = {}): Promise<Response> {
  if (!googleReady(env)) return json({ error: "Google sign-in is not configured" }, 503);
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);

  let body: { credential?: unknown; state?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ error: "Invalid body" }, 400);
  }
  const { credential, state } = body;
  if (typeof credential !== "string" || credential.length > 4096) return json({ error: "Missing credential" }, 400);

  let nonce: string | undefined;
  if (state !== undefined) {
    const [cookieState, cookieNonce] = (readCookie(req, OAUTH_COOKIE) ?? "").split(".");
    if (typeof state !== "string" || !cookieState || state !== cookieState) return json({ error: "Sign-in expired, please try again" }, 401);
    nonce = cookieNonce;
  }

  let user: GoogleUser;
  try {
    const now = deps.now?.() ?? Date.now();
    user = await verifyGoogleIdToken(credential, env.GOOGLE_CLIENT_ID, deps.getKeys, Math.floor(now / 1000), nonce);
  } catch (e) {
    if (e instanceof AuthError) return json({ error: e.message }, 401);
    throw e;
  }

  const id = deps.newId?.() ?? randomId();
  const session: Session = { user, created: deps.now?.() ?? Date.now() };
  let headers: Headers;
  try {
    headers = await sessionHeaders(env, id, session, req);
  } catch (e) {
    if (e instanceof AuthError) return json({ error: e.message }, 429);
    throw e;
  }
  headers.set("content-type", "application/json; charset=utf-8");
  if (state !== undefined) headers.append("set-cookie", `${OAUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return new Response(JSON.stringify({ user: publicUser(user) }), { status: 200, headers });
}

/** POST /api/auth/logout */
export async function handleLogout(req: Request, env: Env): Promise<Response> {
  if (configured(env)) {
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    const s = await getSession(req, env);
    if (s) await env.LAH_KV.delete(`session:${s.id}`);
  }
  return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0, isSecure(req)) });
}

/**
 * DELETE /api/account: deletes the signed-in account and everything stored with it (synced data, profile, friend code,
 * friends list, live links, rosters posted in Discord) and ends every remembered session.
 */
export async function handleDeleteAccount(req: Request, env: Env): Promise<Response> {
  if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
  if (req.method !== "DELETE") return json({ error: "Method not allowed" }, 405, { allow: "DELETE" });
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  const s = await getSession(req, env);
  if (!s) return json({ error: "Not signed in" }, 401);
  const sub = s.session.user.sub;

  let code: unknown;
  try {
    code = JSON.parse((await env.LAH_KV.get(`profile:${sub}`)) ?? "{}")?.code;
  } catch {
    code = undefined;
  }
  if (typeof code === "string" && code && (await env.LAH_KV.get(`code:${code}`)) === sub) await env.LAH_KV.delete(`code:${code}`);

  await stopAllShares(env, sub);
  await forgetRosterPosts(env, sub);
  const sessions = new Set([...(await sessionIds(env, sub)), s.id]);
  const keys = [`data:${sub}`, `profile:${sub}`, `friends:${sub}`, `sessions:${sub}`, ...[...sessions].map((id) => `session:${id}`)];
  for (const k of keys) await env.LAH_KV.delete(k);

  return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0, isSecure(req)), "cache-control": "no-store" });
}

/**
 * True when the user may edit site-wide content: signed in with Google, with a verified email listed in ADMIN_EMAILS.
 * Discord sign-ins never get owner rights, even with the same email.
 */
export function isAdmin(env: Env, user: GoogleUser | undefined): boolean {
  if (!user?.email || !user.emailVerified || user.sub.startsWith("discord:")) return false;
  const admins = (env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return admins.includes(user.email.toLowerCase());
}

/** GET /api/auth/me: who is signed in, plus the sign-in config so a page load needs one request for both. */
export async function handleMe(req: Request, env: Env): Promise<Response> {
  const config = authConfig(env);
  if (!configured(env)) return json({ user: null, config });
  const s = await getSession(req, env);
  return json({ config, user: s ? { ...publicUser(s.session.user), admin: isAdmin(env, s.session.user) } : null });
}

/** GET / PUT /api/data: the signed-in user's saved planner + builds. */
export async function handleData(req: Request, env: Env, deps: Deps = {}): Promise<Response> {
  if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
  const s = await getSession(req, env);
  if (!s) return json({ error: "Not signed in" }, 401);
  const key = `data:${s.session.user.sub}`;

  if (req.method === "GET") {
    const raw = await env.LAH_KV.get(key);
    return json(raw ? JSON.parse(raw) : { data: null, updatedAt: null });
  }

  if (req.method === "PUT") {
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_DATA_BYTES) return json({ error: "Too large" }, 413);
    let body: { data?: unknown };
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const input = body.data;
    if (!input || typeof input !== "object" || Array.isArray(input)) return json({ error: "Expected { data: {...} }" }, 400);

    if (!(await underDailyLimit(env, "save", s.session.user.sub, deps.now?.()))) return json({ error: "Too many saves today. Your changes stay in this browser and sync tomorrow." }, 429);

    const data: Record<string, unknown> = {};
    for (const f of SYNC_FIELDS) if (f in input) data[f] = (input as Record<string, unknown>)[f];
    // The roster text can also be edited in Discord: a tab that doesn't know about a newer edit doesn't undo it.
    const stored = JSON.parse((await env.LAH_KV.get(key)) ?? "null") as { data?: Record<string, unknown> } | null;
    if ("rosterCard" in data) {
      const editedAt = (v: unknown) => Math.min(Number((v as { editedAt?: unknown } | null | undefined)?.editedAt) || 0, deps.now?.() ?? Date.now());
      if (editedAt(stored?.data?.rosterCard) > editedAt(data.rosterCard)) data.rosterCard = stored!.data!.rosterCard;
    }
    const record = { data, updatedAt: new Date(deps.now?.() ?? Date.now()).toISOString() };
    await env.LAH_KV.put(key, JSON.stringify(record));
    // An account's first save: a roster written in Discord before that becomes part of it.
    if (!stored?.data) record.data = (await takeOverGuests(env, s.session.user.sub)) ?? data;
    deps.onSave?.(s.session.user.sub, record.data);
    return json(record);
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, PUT" });
}
