/**
 * GET /api/checks: the newest item of each News section, for the red "new" dots. One request per page load instead of
 * one per section; the answer is kept at the edge for a minute.
 */
import type { NewsPayload } from "../../src/lib/news.ts";
import type { NewsChecks } from "../../src/lib/newsAlerts.ts";
import { balance, streams } from "./feeds.ts";
import { onRequestGet as news } from "./news.ts";

interface Ctx {
  request: Request;
  waitUntil(p: Promise<unknown>): void;
  /** When the TL;DR notes last changed. */
  tldrUpdated(): Promise<string | undefined>;
}

export async function checks({ request, waitUntil, tldrUpdated }: Ctx): Promise<Response> {
  const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
  const key = new Request(new URL("/api/checks", request.url).toString());
  const hit = await cache?.match(key);
  if (hit) return hit;

  const ask = async <T>(handler: (c: { request: Request; waitUntil: Ctx["waitUntil"] }) => Promise<Response>, path: string) => {
    const res = await handler({ request: new Request(new URL(path, request.url).toString()), waitUntil });
    return res.ok ? ((await res.json()) as { items: T[] }).items[0] : undefined;
  };
  // A section that can't be reached is left out: no dot changes for it.
  const [n, s, t, b] = await Promise.allSettled([
    ask<NewsPayload["items"][number]>(news, "/api/news?fresh=1"),
    ask<{ id: string }>(streams, "/api/streams"),
    tldrUpdated(),
    ask<{ url: string }>(balance, "/api/balance"),
  ]);
  const body: NewsChecks = {
    "/news": n.status === "fulfilled" ? n.value?.url : undefined,
    "/news/korea-live": s.status === "fulfilled" ? s.value?.id : undefined,
    "/news/tldr": t.status === "fulfilled" ? t.value : undefined,
    "/news/balance": b.status === "fulfilled" ? b.value?.url : undefined,
  };
  const out = new Response(JSON.stringify(body), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60, s-maxage=60" } });
  if (cache) waitUntil(cache.put(key, out.clone()));
  return out;
}
