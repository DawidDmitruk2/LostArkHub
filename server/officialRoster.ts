/**
 * Drop-in replacements for GET /api/roster and GET /api/character that read the official Lost Ark Open API.
 *
 * NOT CONNECTED YET: server/worker.ts doesn't route here. See docs/official-api-switch.md.
 * Needs the secret LOSTARK_API_KEY. Answers are cached at the edge, because the key's limit is shared by all visitors.
 */
import { OfficialApiError, fetchOfficialCharacter, fetchOfficialRoster } from "../src/lib/officialApi.ts";
import { isRegion, type RosterPayload, type RosterRegion } from "../src/lib/roster.ts";

export interface OfficialEnv {
  LOSTARK_API_KEY?: string;
}

interface Ctx {
  waitUntil(promise: Promise<unknown>): void;
}

const TTL = 600;

const json = (body: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store" },
  });

async function lookup(req: Request, env: OfficialEnv, ctx: Ctx, read: (region: RosterRegion, name: string, key: string) => Promise<unknown>): Promise<Response> {
  const url = new URL(req.url);
  const region = url.searchParams.get("region")?.toUpperCase();
  const name = url.searchParams.get("name")?.trim() ?? "";
  if (!isRegion(region) || !name || name.length > 32) return json({ error: "Pick a region and enter a character name" }, 400);
  if (!env.LOSTARK_API_KEY) return json({ error: "Character lookup isn't set up" }, 503);

  const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
  const cacheKey = new Request(`${url.origin}${url.pathname}?source=official&region=${region}&name=${encodeURIComponent(name.toLowerCase())}`);
  const hit = await cache?.match(cacheKey);
  if (hit) return hit;

  try {
    const found = await read(region, name, env.LOSTARK_API_KEY);
    const res = found ? json(found, 200, TTL) : json({ error: `No character named ${name} found on ${region}` }, 404, 60);
    if (cache) ctx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  } catch (err) {
    return json({ error: err instanceof OfficialApiError ? err.message : "Lookup failed" }, 502);
  }
}

export const handleOfficialRoster = (req: Request, env: OfficialEnv, ctx: Ctx) =>
  lookup(req, env, ctx, async (region, name, key) => {
    const members = await fetchOfficialRoster(region, name, key);
    return members.length ? ({ region, name, members } satisfies RosterPayload) : null;
  });

export const handleOfficialCharacter = (req: Request, env: OfficialEnv, ctx: Ctx) =>
  lookup(req, env, ctx, async (region, name, key) => {
    const character = await fetchOfficialCharacter(region, name, key);
    return character ? { region, character } : null;
  });
