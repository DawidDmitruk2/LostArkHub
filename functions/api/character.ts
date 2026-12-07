/**
 * GET /api/character?region=NA&name=Foo
 * Looks up a single character on lostark.bible (class, item level, combat power) for the planner's
 * "Add character" form.
 */
import { fetchCharacter, isRegion } from "../../src/lib/roster.ts";

const json = (body: unknown, status = 200, maxAge = 300) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${maxAge}` },
  });

export const onRequestGet = async ({ request }: { request: Request }): Promise<Response> => {
  const url = new URL(request.url);
  const region = url.searchParams.get("region")?.toUpperCase();
  const name = url.searchParams.get("name")?.trim() ?? "";
  if (!isRegion(region) || !name || name.length > 32) return json({ error: "Pick a region and enter a character name" }, 400, 0);
  try {
    const character = await fetchCharacter(region, name);
    if (!character) return json({ error: `${name} isn't on lostark.bible for ${region} yet` }, 404, 60);
    return json({ region, character });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Lookup failed" }, 502, 0);
  }
};
