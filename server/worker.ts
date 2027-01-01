/**
 * Cloudflare Workers entry point. Static files in dist/ are served by the ASSETS binding;
 * wrangler.jsonc sends /api/* here first (run_worker_first), everything else goes straight to assets.
 */
import { checks } from "../functions/api/checks.ts";
import { balance, liveStreams, streams } from "../functions/api/feeds.ts";
import { onRequestGet as character } from "../functions/api/character.ts";
import { onRequestGet as logs } from "../functions/api/logs.ts";
import { onRequestGet as news } from "../functions/api/news.ts";
import { onRequestGet as roster } from "../functions/api/roster.ts";
import { handlePortrait, handleProfile } from "./profile.ts";
import { onRequestGet as serverStatus } from "../functions/api/status.ts";
import { NEWS_SOURCE, parseNews } from "../src/lib/news.ts";
import { fetchPage, updateAutoTldrs, type Ai } from "./autoTldr.ts";
import { handleGlobalBalance, updateGlobalBalance } from "./globalBalance.ts";
import { handleConfig, handleData, handleDeleteAccount, handleLogin, handleLoginStart, handleLogout, handleMe } from "./api.ts";
import { handleDiscordLink, handleInteraction, setupBot, type BotEnv } from "./discordBot.ts";
import { handleDiscordCallback, handleDiscordStart } from "./discord.ts";
import { handleFriends, handleGuides, handleNewsTldr, handlePages, handleRaidGuides, handleTldr, handleTldrImage, tldrUpdated } from "./social.ts";
import { cleanUp, ipKey, withUserDb } from "./userDb.ts";
import { handleShare } from "./share.ts";
import { handleNotePage, handleSharePage } from "./sharePage.ts";

interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

/** Cloudflare's built-in rate limiter (the `ratelimits` bindings in wrangler.jsonc). */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface WorkerEnv extends BotEnv {
  ASSETS: Fetcher;
  /** Workers AI, used to write TL;DRs of new official posts. */
  AI?: Ai;
  /** Saves and edits (any non-GET /api request): 60 per minute per IP address. Accounts also have daily limits, see userDb.ts. */
  WRITE_LIMITER?: RateLimiter;
  /** Lookups that call other sites (lostark.bible, sign-in redirects): 20 per minute per IP. */
  LOOKUP_LIMITER?: RateLimiter;
}

const LOOKUP_PATHS = new Set(["/api/roster", "/api/logs", "/api/character", "/api/profile", "/api/auth/google/start", "/api/auth/discord/start", "/api/auth/discord/callback"]);

/** Which limiter (and key) a request counts against, or null when it isn't limited. */
export function limitFor(req: Request, path: string, env: WorkerEnv): { limiter: RateLimiter; key: string } | null {
  // Everyone's use of the bot comes from Discord's own addresses; those requests are signed instead.
  if (path === "/api/discord/interactions") return null;
  // Always by address, never by the session cookie: anyone can send a made-up cookie.
  const ip = ipKey(req);
  if (req.method !== "GET" && req.method !== "HEAD") {
    return env.WRITE_LIMITER ? { limiter: env.WRITE_LIMITER, key: `ip:${ip}` } : null;
  }
  // The Armory looks up a whole roster at once, so it counts separately and can't use up the others' share.
  if (LOOKUP_PATHS.has(path) && env.LOOKUP_LIMITER) return { limiter: env.LOOKUP_LIMITER, key: path === "/api/profile" ? `armory:${ip}` : `ip:${ip}` };
  return null;
}

type Handler = (req: Request, env: WorkerEnv, ctx: ExecutionContext) => Response | Promise<Response>;

/** path -> method -> handler ("*" matches any method). */
const ROUTES: Record<string, Record<string, Handler>> = {
  "/api/checks": { GET: (request, env, ctx) => checks({ request, waitUntil: (p) => ctx.waitUntil(p), tldrUpdated: () => tldrUpdated(env) }) },
  "/api/news": { GET: (request, _env, ctx) => news({ request, waitUntil: (p) => ctx.waitUntil(p) }) },
  "/api/streams": { GET: (request, _env, ctx) => streams({ request, waitUntil: (p) => ctx.waitUntil(p) }) },
  "/api/streams/live": { GET: (request, _env, ctx) => liveStreams({ request, waitUntil: (p) => ctx.waitUntil(p) }) },
  "/api/balance": { GET: (request, _env, ctx) => balance({ request, waitUntil: (p) => ctx.waitUntil(p) }) },
  "/api/balance/global": { GET: (_req, env) => handleGlobalBalance(env) },
  "/api/status": { GET: (request, _env, ctx) => serverStatus({ request, waitUntil: (p) => ctx.waitUntil(p) }) },
  "/api/roster": { GET: (request) => roster({ request }) },
  "/api/logs": { GET: (request) => logs({ request }) },
  "/api/character": { GET: (request) => character({ request }) },
  "/api/profile": { GET: (request, _env, ctx) => handleProfile(request, ctx) },
  "/api/portrait": { GET: (request, _env, ctx) => handlePortrait(request, ctx) },
  "/api/friends": { "*": (req, env) => handleFriends(req, env) },
  "/api/tldr": { "*": (req, env) => handleTldr(req, env) },
  "/api/guides": { "*": (req, env) => handleGuides(req, env) },
  "/api/pages": { "*": (req, env) => handlePages(req, env) },
  "/api/raidguides": { "*": (req, env) => handleRaidGuides(req, env) },
  "/api/newstldr": { "*": (req, env) => handleNewsTldr(req, env) },
  "/api/share": { "*": (req, env) => handleShare(req, env) },
  "/api/auth/config": { GET: (_req, env) => handleConfig(env) },
  "/api/auth/google": { POST: (req, env) => handleLogin(req, env) },
  "/api/auth/google/start": { GET: (req, env) => handleLoginStart(req, env) },
  "/api/auth/discord/start": { GET: (req, env) => handleDiscordStart(req, env) },
  "/api/auth/discord/callback": { GET: (req, env) => handleDiscordCallback(req, env) },
  "/api/auth/logout": { POST: (req, env) => handleLogout(req, env) },
  "/api/auth/me": { GET: (req, env) => handleMe(req, env) },
  "/api/data": { "*": (req, env) => handleData(req, env) },
  "/api/discord/interactions": { POST: (req, env, ctx) => handleInteraction(req, env, ctx) },
  "/api/discord/link": { "*": (req, env) => handleDiscordLink(req, env) },
  "/api/account": { "*": (req, env) => handleDeleteAccount(req, env) },
};

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });

export default {
  async fetch(request: Request, rawEnv: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const env = withUserDb(rawEnv);
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) {
      const rule = limitFor(request, pathname.replace(/\/+$/, ""), env);
      if (rule && !(await rule.limiter.limit({ key: rule.key })).success) {
        return json({ error: "Too many requests. Please wait a minute and try again." }, 429, { "retry-after": "60", "cache-control": "no-store" });
      }
    }
    if (pathname.startsWith("/api/tldr/images")) return handleTldrImage(request, env);
    const route = ROUTES[pathname.startsWith("/api/share/") ? "/api/share" : pathname.replace(/\/+$/, "")];
    if (route) {
      const method = request.method === "HEAD" ? "GET" : request.method;
      const handler = route[method] ?? route["*"];
      if (!handler) return json({ error: "Method not allowed" }, 405, { allow: Object.keys(route).join(", ") });
      try {
        return await handler(request, env, ctx);
      } catch (err) {
        // Most likely a used-up daily storage limit.
        console.error(`${request.method} ${pathname} failed:`, err instanceof Error ? err.message : err);
        return json({ error: "The server is busy. Please try again later." }, 503, { "cache-control": "no-store" });
      }
    }
    if (pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    // Shared raid group pages get link-preview tags (Discord etc.) filled in from the saved groups.
    if (pathname.startsWith("/share/") && (request.method === "GET" || request.method === "HEAD")) return handleSharePage(request, env).catch(() => env.ASSETS.fetch(request));
    if (pathname === "/news/tldr" && (request.method === "GET" || request.method === "HEAD")) return handleNotePage(request, env);
    return env.ASSETS.fetch(request);
  },

  /** Cron trigger (wrangler.jsonc): checks a new official post for a Korean balance patch, then writes its TL;DR. */
  async scheduled(event: { scheduledTime?: number } | undefined, env: WorkerEnv): Promise<void> {
    const at = new Date(event?.scheduledTime ?? Date.now());
    if (env.DB && at.getUTCHours() === 0 && at.getUTCMinutes() < 30) await cleanUp(env.DB).catch((err) => console.error("Clean-up failed:", err));
    await setupBot(env).catch((err) => console.error("Bot set-up failed:", err));
    const items = parseNews(await fetchPage(NEWS_SOURCE));
    try {
      const checked = await updateGlobalBalance(env, items);
      if (checked) {
        console.log(`Checked ${checked} for a balance patch`);
        return; // One job per run keeps CPU time low; the TL;DR follows next run.
      }
    } catch (err) {
      console.error("Balance patch check failed:", err instanceof Error ? err.message : err);
    }
    const url = await updateAutoTldrs(env, { items });
    if (url) console.log(`Processed TL;DR for ${url}`);
  },
};
