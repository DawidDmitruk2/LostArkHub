/**
 * GET /api/log?id=<lostark.bible log id>
 * One log's players (DPS, buffs, percentiles), for saving a pasted log link. Logs never change, so results are cached for a day.
 */
import { fetchLog } from "../../src/lib/logs";

const TTL = 86_400;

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
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[\w-]{4,24}$/.test(id)) return json({ error: "That doesn't look like a lostark.bible log link" }, 400, 0);
  const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
  const key = new Request(new URL(`/api/log?id=${id}`, request.url).toString());
  const hit = await cache?.match(key);
  if (hit) return hit;
  try {
    const out = await fetchLog(id);
    if ("error" in out) return json(out, 404, 60);
    const res = json({ players: out });
    if (cache) waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Lookup failed" }, 502, 0);
  }
};
