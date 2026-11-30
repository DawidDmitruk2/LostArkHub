/**
 * GET /api/streams  Latest Korean Lost Ark livestreams (official YouTube channel feed).
 * GET /api/balance  Latest Korean notices that mention balance changes (Stove).
 * Both are cached at the edge for 30 minutes.
 */
import {
  KR_BALANCE_SEARCH,
  KR_YOUTUBE_FEED,
  isLivestream,
  parseKrNotices,
  parseYouTubeFeed,
  type FeedPayload,
} from "../../src/lib/feeds";

const TTL = 1800;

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

function cached<T>(path: string, source: string, load: (body: string) => T[]) {
  return async ({ request, waitUntil }: Ctx): Promise<Response> => {
    const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
    const key = new Request(new URL(path, request.url).toString());
    const hit = await cache?.match(key);
    if (hit) return hit;
    try {
      const res = await fetch(source, { headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", "accept-language": "ko,en;q=0.8" } });
      if (!res.ok) return json({ error: `Upstream responded ${res.status}` }, 502, 60);
      const items = load(await res.text());
      const out = json({ source, fetchedAt: new Date().toISOString(), items } satisfies FeedPayload<T>);
      if (cache) waitUntil(cache.put(key, out.clone()));
      return out;
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : "Fetch failed" }, 502, 60);
    }
  };
}

export const streams = cached("/api/streams", KR_YOUTUBE_FEED, (xml) => {
  const videos = parseYouTubeFeed(xml);
  const live = videos.filter((v) => isLivestream(v.title));
  return live.length ? live : videos;
});

export const balance = cached("/api/balance", KR_BALANCE_SEARCH, parseKrNotices);
