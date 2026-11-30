/**
 * GET /api/streams  Latest Korean Lost Ark livestreams (official YouTube channel feed).
 * GET /api/balance  Balance patches: Maxroll's write-ups, plus the newest Korean notice when Maxroll hasn't covered it yet.
 * Both are cached at the edge for 30 minutes.
 */
import maxrollSnapshot from "../../src/data/maxroll-balance-snapshot.json";
import {
  MAXROLL_NEWS,
  mergeBalance,
  parseMaxrollBalance,
  type BalancePatch,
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

const UA = { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", "accept-language": "ko,en;q=0.8" };

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${new URL(url).hostname} responded ${res.status}`);
  return res.text();
}

function cached<T>(path: string, source: string, load: () => Promise<T[]>) {
  return async ({ request, waitUntil }: Ctx): Promise<Response> => {
    const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
    const key = new Request(new URL(path, request.url).toString());
    const hit = await cache?.match(key);
    if (hit) return hit;
    try {
      const items = await load();
      const out = json({ source, fetchedAt: new Date().toISOString(), items } satisfies FeedPayload<T>);
      if (cache) waitUntil(cache.put(key, out.clone()));
      return out;
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : "Fetch failed" }, 502, 60);
    }
  };
}

export const streams = cached("/api/streams", KR_YOUTUBE_FEED, async () => {
  const videos = parseYouTubeFeed(await fetchText(KR_YOUTUBE_FEED));
  const live = videos.filter((v) => isLivestream(v.title));
  return live.length ? live : videos;
});

/**
 * Maxroll's English write-ups first. If Maxroll can't be reached from here, the bundled snapshot of its
 * articles stands in, so known patches still link to Maxroll. Only a Korean patch newer than every
 * Maxroll article is linked to the Korean notice (through Google Translate).
 */
export const balance = cached("/api/balance/v2", MAXROLL_NEWS, async () => {
  const [mx, kr] = await Promise.allSettled([fetchText(MAXROLL_NEWS), fetchText(KR_BALANCE_SEARCH)]);
  const live = mx.status === "fulfilled" ? parseMaxrollBalance(mx.value) : [];
  const known = new Map<string, BalancePatch>();
  for (const p of [...live, ...(maxrollSnapshot.items as BalancePatch[])]) if (!known.has(p.url)) known.set(p.url, p);
  const maxroll = [...known.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  const korean = kr.status === "fulfilled" ? parseKrNotices(kr.value) : [];
  return mergeBalance(maxroll, korean);
});
