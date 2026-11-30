/// <reference types="vitest/config" />
import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { NEWS_SOURCE, parseNews } from "./src/lib/news";
import { fetchRoster, isRegion } from "./src/lib/roster";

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
  configureServer: (s) => void s.middlewares.use(newsHandler).use(rosterHandler),
  configurePreviewServer: (s) => void s.middlewares.use(newsHandler).use(rosterHandler),
});

export default defineConfig({
  plugins: [react(), newsApi()],
  build: { outDir: "dist", sourcemap: false },
  test: { environment: "node" },
});
