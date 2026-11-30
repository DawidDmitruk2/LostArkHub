/// <reference types="vitest/config" />
import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { NEWS_SOURCE, parseNews } from "./src/lib/news";
import { fetchRoster, isRegion } from "./src/lib/roster";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { KV } from "./server/api";
import worker from "./server/worker";

/** GOOGLE_CLIENT_ID from the environment, else from wrangler.jsonc "vars". */
function devClientId(): string | undefined {
  if (process.env.GOOGLE_CLIENT_ID) return process.env.GOOGLE_CLIENT_ID;
  try {
    const cfg = JSON.parse(readFileSync("wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, ""));
    return cfg.vars?.GOOGLE_CLIENT_ID;
  } catch {
    return undefined;
  }
}

/** Stand-in for the LAH_KV namespace during `vite dev`, saved under .wrangler/ so sessions survive restarts. */
function fileKV(path: string): KV {
  const load = (): Record<string, string> => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {});
  const store = (data: Record<string, string>) => {
    mkdirSync(path.replace(/\/[^/]+$/, ""), { recursive: true });
    writeFileSync(path, JSON.stringify(data));
  };
  return {
    get: async (k) => load()[k] ?? null,
    put: async (k, v) => store({ ...load(), [k]: v }),
    delete: async (k) => {
      const d = load();
      delete d[k];
      store(d);
    },
  };
}

/** Runs the Worker's sign-in and account-data routes (/api/auth/*, /api/data) inside the Vite server. */
function authHandler(): Connect.NextHandleFunction {
  const env = {
    LAH_KV: fileKV(".wrangler/vite-dev-kv.json"),
    GOOGLE_CLIENT_ID: devClientId(),
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  };
  const ctx = { waitUntil: () => {} };
  return async (req, res, next) => {
    const path = req.url?.split("?")[0] ?? "";
    if (!path.startsWith("/api/auth/") && path !== "/api/data") return next();
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
      const method = req.method ?? "GET";
      const request = new Request(`http://${req.headers.host}${req.url}`, {
        method,
        headers,
        body: method === "GET" || method === "HEAD" ? undefined : Buffer.concat(chunks),
      });
      const out = await worker.fetch(request, env, ctx);
      res.statusCode = out.status;
      out.headers.forEach((v, k) => k !== "set-cookie" && res.setHeader(k, v));
      const cookies = out.headers.getSetCookie();
      if (cookies.length) res.setHeader("set-cookie", cookies);
      res.end(Buffer.from(await out.arrayBuffer()));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Dev auth failed" }));
    }
  };
}

/** Serves /api/news during `vite dev` / `vite preview`, mirroring functions/api/news.ts. */
const newsHandler: Connect.NextHandleFunction = async (req, res, next) => {
  if (req.url?.split("?")[0] !== "/api/news") return next();
  try {
    const upstream = await fetch(NEWS_SOURCE, { headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)" } });
    const items = upstream.ok ? parseNews(await upstream.text()) : [];
    res.statusCode = items.length ? 200 : 502;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(items.length ? { source: NEWS_SOURCE, fetchedAt: new Date().toISOString(), items } : { error: "upstream" }));
  } catch {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: "fetch failed" }));
  }
};

/** Serves /api/roster during dev / preview, mirroring functions/api/roster.ts. */
const rosterHandler: Connect.NextHandleFunction = async (req, res, next) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/api/roster") return next();
  res.setHeader("content-type", "application/json");
  const region = url.searchParams.get("region")?.toUpperCase();
  const name = url.searchParams.get("name")?.trim() ?? "";
  if (!isRegion(region) || !name) {
    res.statusCode = 400;
    return void res.end(JSON.stringify({ error: "Pick a region and enter a character name" }));
  }
  try {
    const members = await fetchRoster(region, name);
    res.statusCode = members.length ? 200 : 404;
    res.end(JSON.stringify(members.length ? { region, name, members } : { error: `No character named ${name} found on ${region}` }));
  } catch (err) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Lookup failed" }));
  }
};

const newsApi = (): Plugin => ({
  name: "lah-news-api",
  configureServer: (s) => void s.middlewares.use(newsHandler).use(rosterHandler).use(authHandler()),
  configurePreviewServer: (s) => void s.middlewares.use(newsHandler).use(rosterHandler).use(authHandler()),
});

export default defineConfig({
  plugins: [react(), newsApi()],
  build: { outDir: "dist", sourcemap: false },
  test: { environment: "node" },
});
