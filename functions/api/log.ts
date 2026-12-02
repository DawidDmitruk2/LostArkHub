/**
 * GET /api/log?id=<lostark.bible log id>&region=NA&names=Foo,Bar
 * One log, for saving a pasted log link. First looks for it in the named roster characters' recent logs
 * (small and exact); otherwise reads the log page itself and returns every player (cached for a day; logs never change).
 */
import { fetchLog, findInCharacterLogs } from "../../src/lib/logs";
import { isRegion } from "../../src/lib/roster";

const TTL = 86_400;
const MAX_NAMES = 40;

interface Ctx {
  request: Request;
  waitUntil(p: Promise<unknown>): void;
}

const json = (body: unknown, status = 200, maxAge = TTL) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${maxAge}, s-maxage=${maxAge}` },
  });

export const onRequestGet = async ({ request, waitUntil }: Ctx): Promise<Response> => {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  if (!/^[\w-]{4,24}$/.test(id)) return json({ error: "That doesn't look like a lostark.bible log link" }, 400, 0);
  const region = url.searchParams.get("region")?.toUpperCase();
  const names = [...new Set((url.searchParams.get("names") ?? "").split(",").map((n) => n.trim()).filter((n) => n && n.length <= 32))].slice(0, MAX_NAMES);

  try {
    if (isRegion(region) && names.length > 0) {
      const mine = await findInCharacterLogs(region, names, id);
      if (mine.length > 0) return json({ players: mine }, 200, 0);
    }

    const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
    const key = new Request(new URL(`/api/log?id=${id}`, request.url).toString());
    const hit = await cache?.match(key);
    if (hit) return hit;
    const out = await fetchLog(id);
    if ("error" in out) return json(out, 404, 60);
    const res = json({ players: out });
    if (cache) waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Lookup failed" }, 502, 0);
  }
};
