/**
 * GET /api/streams  Latest Korean Lost Ark livestreams (official YouTube channel feed).
 * GET /api/balance  Balance patches: Maxroll's write-ups, plus the newest Korean notice when Maxroll hasn't covered it yet.
 * GET /api/streams/live  The channel's stream that is on air now and/or the next scheduled one (cached 5 minutes).
 * The feeds are cached at the edge for 30 minutes.
 */
import maxrollSnapshot from "../../src/data/maxroll-balance-snapshot.json" with { type: "json" };
import {
  MAXROLL_NEWS,
  mergeBalance,
  parseMaxrollBalance,
  type BalancePatch,
  KR_BALANCE_SEARCH,
  KR_YOUTUBE_FEED,
  KR_YOUTUBE_STREAMS,
  isLivestream,
  parseKrNotices,
  parseLiveDetails,
  parseStreamsPageIds,
  type LiveStream,
  parseYouTubeFeed,
  type FeedPayload,
} from "../../src/lib/feeds.ts";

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
/** YouTube sends visitors from some regions to a cookie-consent page first; this cookie skips it. */
const YT = { ...UA, cookie: "SOCS=CAI" };

async function fetchText(url: string, headers: Record<string, string> = UA): Promise<string> {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${new URL(url).hostname} responded ${res.status}`);
  return res.text();
}

function cached<T>(path: string, source: string, load: () => Promise<T[]>, ttl = TTL) {
  return async ({ request, waitUntil }: Ctx): Promise<Response> => {
    const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
    const key = new Request(new URL(path, request.url).toString());
    const hit = await cache?.match(key);
    if (hit) return hit;
    try {
      const items = await load();
      const out = json({ source, fetchedAt: new Date().toISOString(), items } satisfies FeedPayload<T>, 200, ttl);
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
 * Checks the newest few broadcasts (top of the /streams tab plus the newest livestreams in the feed) on their watch
 * pages, which say whether they're on air or scheduled. Returns the live one first, then the next scheduled one.
 */
export const liveStreams = cached(
  "/api/streams/live",
  KR_YOUTUBE_STREAMS,
  async () => {
    const [page, feed] = await Promise.allSettled([fetchText(KR_YOUTUBE_STREAMS, YT), fetchText(KR_YOUTUBE_FEED)]);
    if (page.status === "rejected" && feed.status === "rejected") throw page.reason;
    const ids = [
      ...(page.status === "fulfilled" ? parseStreamsPageIds(page.value, 3) : []),
      ...(feed.status === "fulfilled" ? parseYouTubeFeed(feed.value).filter((v) => isLivestream(v.title)).slice(0, 2).map((v) => v.id) : []),
    ].filter((id, i, all) => all.indexOf(id) === i);
    const found = await Promise.all(
      ids.slice(0, 5).map((id) =>
        fetchText(`https://www.youtube.com/watch?v=${id}`, YT)
          .then((html) => parseLiveDetails(html, id))
          .catch(() => null),
      ),
    );
    const streams = found.filter((s): s is LiveStream => !!s);
    const live = streams.find((s) => s.state === "live");
    const next = streams.filter((s) => s.state === "upcoming").sort((a, b) => a.start.localeCompare(b.start))[0];
    return [live, next].filter((s): s is LiveStream => !!s);
  },
  300,
);

/**
 * Maxroll's English write-ups first. If Maxroll can't be reached from here, the bundled snapshot of its
 * articles stands in, so known patches still link to Maxroll, and a newer patch links to Maxroll's news page.
 * Only a patch Maxroll really hasn't covered is linked to the Korean notice (through Google Translate).
 */
export const balance = cached("/api/balance/v3", MAXROLL_NEWS, async () => {
  const [mx, kr] = await Promise.allSettled([fetchText(MAXROLL_NEWS), fetchText(KR_BALANCE_SEARCH)]);
  const live = mx.status === "fulfilled" ? parseMaxrollBalance(mx.value) : [];
  const known = new Map<string, BalancePatch>();
  for (const p of [...live, ...(maxrollSnapshot.items as BalancePatch[])]) if (!known.has(p.url)) known.set(p.url, p);
  const maxroll = [...known.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  const korean = kr.status === "fulfilled" ? parseKrNotices(kr.value) : [];
  return mergeBalance(maxroll, korean, live.length > 0);
});
