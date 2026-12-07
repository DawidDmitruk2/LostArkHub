/**
 * Cloudflare Pages Function: GET /api/news
 * Fetches the official Lost Ark news list and returns it as JSON, cached at the edge for 30 minutes.
 * `?fresh=1` (sent on a page load or refresh) skips the cache and checks playlostark.com again, unless the cached
 * copy is under a minute old, so lots of refreshes still reach the official site at most once a minute.
 */
import { NEWS_SOURCE, parseNews, type NewsPayload } from "../../src/lib/news.ts";

const TTL = 1800;
const FRESH_MIN_AGE_MS = 60_000;

interface Ctx {
  request: Request;
  waitUntil(p: Promise<unknown>): void;
}

const json = (body: unknown, status = 200, maxAge = TTL) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": `public, max-age=${Math.min(maxAge, 300)}, s-maxage=${maxAge}`,
    },
  });

/** How long ago the cached copy was fetched from playlostark.com (Infinity if unknown). */
async function ageOf(res: Response): Promise<number> {
  try {
    const { fetchedAt } = (await res.clone().json()) as Partial<NewsPayload>;
    const t = fetchedAt ? Date.parse(fetchedAt) : NaN;
    return Number.isFinite(t) ? Date.now() - t : Infinity;
  } catch {
    return Infinity;
  }
}

export const onRequestGet = async ({ request, waitUntil }: Ctx): Promise<Response> => {
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
  const key = new Request(new URL("/api/news", request.url).toString());
  const hit = await cache?.match(key);
  if (hit && (!fresh || (await ageOf(hit)) < FRESH_MIN_AGE_MS)) return hit;

  try {
    const res = await fetch(NEWS_SOURCE, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", accept: "text/html" },
    });
    if (!res.ok) return hit ?? json({ error: `Upstream responded ${res.status}` }, 502, 60);
    const items = parseNews(await res.text());
    if (items.length === 0) return hit ?? json({ error: "No news items found upstream" }, 502, 60);

    const out = json({ source: NEWS_SOURCE, fetchedAt: new Date().toISOString(), items } satisfies NewsPayload);
    if (cache) waitUntil(cache.put(key, out.clone()));
    return out;
  } catch (err) {
    return hit ?? json({ error: err instanceof Error ? err.message : "Fetch failed" }, 502, 60);
  }
};
