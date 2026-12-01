/**
 * Cloudflare Workers entry point. Static files in dist/ are served by the ASSETS binding;
 * wrangler.jsonc sends /api/* here first (run_worker_first), everything else goes straight to assets.
 */
import { balance, streams } from "../functions/api/feeds";
import { onRequestGet as logs } from "../functions/api/logs";
import { onRequestGet as news } from "../functions/api/news";
import { onRequestGet as roster } from "../functions/api/roster";
import { handleConfig, handleData, handleLogin, handleLoginStart, handleLogout, handleMe, type Env } from "./api";
import { handleDiscordCallback, handleDiscordStart } from "./discord";
import { handleFriends, handleGuides, handleTldr, handleTldrImage } from "./social";
import { handleTranslateImage } from "./translate";

interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface WorkerEnv extends Env {
  ASSETS: Fetcher;
}

type Handler = (req: Request, env: WorkerEnv, ctx: ExecutionContext) => Response | Promise<Response>;

/** path -> method -> handler ("*" matches any method). */
const ROUTES: Record<string, Record<string, Handler>> = {
  "/api/news": { GET: (request, _env, ctx) => news({ request, waitUntil: (p) => ctx.waitUntil(p) }) },
  "/api/streams": { GET: (request, _env, ctx) => streams({ request, waitUntil: (p) => ctx.waitUntil(p) }) },
  "/api/balance": { GET: (request, _env, ctx) => balance({ request, waitUntil: (p) => ctx.waitUntil(p) }) },
  "/api/roster": { GET: (request) => roster({ request }) },
  "/api/logs": { GET: (request) => logs({ request }) },
  "/api/friends": { "*": (req, env) => handleFriends(req, env) },
  "/api/tldr": { "*": (req, env) => handleTldr(req, env) },
  "/api/guides": { "*": (req, env) => handleGuides(req, env) },
  "/api/tldr/translate": { POST: (req, env) => handleTranslateImage(req, env) },
  "/api/auth/config": { GET: (_req, env) => handleConfig(env) },
  "/api/auth/google": { POST: (req, env) => handleLogin(req, env) },
  "/api/auth/google/start": { GET: (req, env) => handleLoginStart(req, env) },
  "/api/auth/discord/start": { GET: (req, env) => handleDiscordStart(req, env) },
  "/api/auth/discord/callback": { GET: (req, env) => handleDiscordCallback(req, env) },
  "/api/auth/logout": { POST: (req, env) => handleLogout(req, env) },
  "/api/auth/me": { GET: (req, env) => handleMe(req, env) },
  "/api/data": { "*": (req, env) => handleData(req, env) },
};

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/tldr/images")) return handleTldrImage(request, env);
    const route = ROUTES[pathname.replace(/\/+$/, "")];
    if (route) {
      const method = request.method === "HEAD" ? "GET" : request.method;
      const handler = route[method] ?? route["*"];
      if (!handler) return json({ error: "Method not allowed" }, 405, { allow: Object.keys(route).join(", ") });
      return handler(request, env, ctx);
    }
    if (pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    return env.ASSETS.fetch(request);
  },
};
