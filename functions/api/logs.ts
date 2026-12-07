/**
 * GET /api/logs?region=NA&names=Foo,Bar
 * Proxies characters' recent clear logs from lostark.bible (which sends no CORS headers).
 */
import { fetchManyLogs, type LogsPayload } from "../../src/lib/logs.ts";
import { isRegion } from "../../src/lib/roster.ts";

const MAX_NAMES = 40;

const json = (body: unknown, status = 200, maxAge = 120) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${maxAge}` },
  });

export const onRequestGet = async ({ request }: { request: Request }): Promise<Response> => {
  const url = new URL(request.url);
  const region = url.searchParams.get("region")?.toUpperCase();
  const names = [...new Set((url.searchParams.get("names") ?? "").split(",").map((n) => n.trim()).filter((n) => n && n.length <= 32))];
  if (!isRegion(region) || names.length === 0) return json({ error: "Pick a region and at least one character" }, 400, 0);
  if (names.length > MAX_NAMES) return json({ error: `At most ${MAX_NAMES} characters at once` }, 400, 0);
  try {
    const results = await fetchManyLogs(region, names);
    return json({ region, results } satisfies LogsPayload);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Lookup failed", blocked: true }, 502, 0);
  }
};
