/**
 * Cloudflare Pages Function: GET /api/roster?region=NA&name=Foo
 * Proxies a character's roster from lostark.bible (which sends no CORS headers).
 */
import { fetchRoster, isRegion, type RosterPayload } from "../../src/lib/roster.ts";

interface Ctx {
  request: Request;
}

const json = (body: unknown, status = 200, maxAge = 300) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${maxAge}` },
  });

export const onRequestGet = async ({ request }: Ctx): Promise<Response> => {
  const url = new URL(request.url);
  const region = url.searchParams.get("region")?.toUpperCase();
  const name = url.searchParams.get("name")?.trim() ?? "";
  if (!isRegion(region) || !name || name.length > 32) return json({ error: "Pick a region and enter a character name" }, 400, 0);
  try {
    const members = await fetchRoster(region, name);
    if (members.length === 0) return json({ error: `No character named ${name} found on ${region}` }, 404, 60);
    return json({ region, name, members } satisfies RosterPayload);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Lookup failed" }, 502, 0);
  }
};
