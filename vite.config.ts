/// <reference types="vitest/config" />
import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { NEWS_SOURCE, parseNews } from "./src/lib/news";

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

const newsApi = (): Plugin => ({
  name: "lah-news-api",
  configureServer: (s) => void s.middlewares.use(newsHandler),
  configurePreviewServer: (s) => void s.middlewares.use(newsHandler),
});

export default defineConfig({
  plugins: [react(), newsApi()],
  build: { outDir: "dist", sourcemap: false },
  test: { environment: "node" },
});
