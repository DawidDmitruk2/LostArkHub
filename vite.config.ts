/// <reference types="vitest/config" />
import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { KV } from "./server/api";
import { sqliteD1 } from "./server/sqliteD1.ts";
import worker from "./server/worker.ts";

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

/** Local-only settings from .dev.vars (gitignored, Wrangler's KEY=value format), e.g. ADMIN_EMAILS=you@example.com. */
function devVars(): Record<string, string> {
  if (!existsSync(".dev.vars")) return {};
  const vars: Record<string, string> = {};
  for (const line of readFileSync(".dev.vars", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m) vars[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return vars;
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

/** Runs the Worker's /api/* routes (news, feeds, roster, logs, sign-in, account data, friends) inside the Vite server. */
function apiHandler(): Connect.NextHandleFunction {
  mkdirSync(".wrangler", { recursive: true });
  const env = {
    LAH_KV: fileKV(".wrangler/vite-dev-kv.json"),
    DB: sqliteD1(".wrangler/vite-dev.sqlite"),
    GOOGLE_CLIENT_ID: devClientId(),
    ADMIN_EMAILS: process.env.ADMIN_EMAILS ?? devVars().ADMIN_EMAILS,
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  };
  const ctx = { waitUntil: () => {} };
  return async (req, res, next) => {
    const path = req.url?.split("?")[0] ?? "";
    if (!path.startsWith("/api/")) return next();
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
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Dev API failed" }));
    }
  };
}

const devApi = (): Plugin => ({
  name: "lah-dev-api",
  configureServer: (s) => void s.middlewares.use(apiHandler()),
  configurePreviewServer: (s) => void s.middlewares.use(apiHandler()),
});

export default defineConfig({
  plugins: [react(), devApi()],
  build: {
    outDir: "dist",
    sourcemap: false,
    // "name.hash", not Vite's usual "name-hash": some browsers stored a wrong copy under the old names for a year (see
    // public/_headers), and new names make them fetch the files again.
    rolldownOptions: {
      output: { entryFileNames: "assets/[name].[hash].js", chunkFileNames: "assets/[name].[hash].js", assetFileNames: "assets/[name].[hash][extname]" },
    },
  },
  test: { environment: "node", setupFiles: ["src/testSetup.ts"] },
});
