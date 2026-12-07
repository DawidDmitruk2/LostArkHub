/**
 * GET /api/status
 * NA and CE server status from the official Lost Ark site, cached at the edge for a minute.
 */
import { STATUS_SOURCE, parseServerStatus, type ServerStatusPayload } from "../../src/lib/serverStatus.ts";

const TTL = 60;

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
  const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
  const key = new Request(new URL("/api/status", request.url).toString());
  const hit = await cache?.match(key);
  if (hit) return hit;

  try {
    const res = await fetch(STATUS_SOURCE, { headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", accept: "text/html" } });
    if (!res.ok) return json({ error: `Upstream responded ${res.status}` }, 502, 30);
    const html = await res.text();
    // Guard against an error or challenge page: the real page always has the region tabs.
    if (!html.includes("ags-ServerStatus")) return json({ error: "Server status page not recognised" }, 502, 30);
    const out = json({ fetchedAt: new Date().toISOString(), regions: parseServerStatus(html) } satisfies ServerStatusPayload);
    if (cache) waitUntil(cache.put(key, out.clone()));
    return out;
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Fetch failed" }, 502, 30);
  }
};
