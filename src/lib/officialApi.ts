/**
 * Roster lookups on Smilegate's official Lost Ark Open API, returning the same shapes as roster.ts.
 *
 * NOT CONNECTED YET: nothing on the site imports this. See docs/official-api-switch.md for how to turn it on.
 * Field names are from the API's own schema (developer-lostark.game.onstove.com, V11, December 2026).
 */
import type { RosterMember, RosterRegion } from "./roster";

export const OFFICIAL_API = "https://developer-lostark.game.onstove.com";

/** Western servers per region. The API lists Korean servers too, and the same name can exist in both. */
export const WESTERN_SERVERS: Record<string, RosterRegion> = {
  inanna: "NA",
  vairgrys: "NA",
  thaemine: "NA",
  elpon: "CE",
  arcturus: "CE",
};

export const regionOfServer = (server: string): RosterRegion | null => WESTERN_SERVERS[server.trim().toLowerCase()] ?? null;

/** Korean class names -> ours, in case Western characters come back with Korean names. */
const KOREAN_CLASSES: Record<string, string> = {
  버서커: "Berserker",
  디스트로이어: "Destroyer",
  워로드: "Gunlancer",
  홀리나이트: "Paladin",
  슬레이어: "Slayer",
  발키리: "Valkyrie",
  가디언나이트: "Guardian Knight",
  아르카나: "Arcanist",
  서머너: "Summoner",
  바드: "Bard",
  소서리스: "Sorceress",
  배틀마스터: "Wardancer",
  인파이터: "Scrapper",
  기공사: "Soulfist",
  창술사: "Glaivier",
  스트라이커: "Striker",
  브레이커: "Breaker",
  블레이드: "Deathblade",
  데모닉: "Shadowhunter",
  리퍼: "Reaper",
  소울이터: "Souleater",
  호크아이: "Sharpshooter",
  데빌헌터: "Deadeye",
  블래스터: "Artillerist",
  스카우터: "Machinist",
  건슬링어: "Gunslinger",
  트레이서: "Tracer",
  도화가: "Artist",
  기상술사: "Aeromancer",
  환수사: "Wildsoul",
  차원술사: "Dimensionalist",
};

export const officialClassName = (name: string) => KOREAN_CLASSES[name.replace(/\s+/g, "")] ?? name.trim();

/** "1,805.00" -> 1805. The API sends item level and combat power as text. */
const num = (v: unknown) => Number(String(v ?? "").replace(/,/g, "")) || 0;

/** One entry of GET /characters/{name}/siblings. */
interface Sibling {
  ServerName?: string;
  CharacterName?: string;
  CharacterClassName?: string;
  ItemAvgLevel?: string;
}

/** The part of GET /armories/characters/{name}/profiles we use. */
interface Profile extends Sibling {
  CombatPower?: string | null;
}

export interface OfficialMember extends RosterMember {
  server: string;
}

function toMember(c: Profile | null | undefined): OfficialMember | null {
  if (!c || typeof c.CharacterName !== "string" || !c.CharacterName) return null;
  const score = num(c.CombatPower);
  return {
    name: c.CharacterName,
    className: officialClassName(String(c.CharacterClassName ?? "")),
    ilvl: num(c.ItemAvgLevel),
    server: String(c.ServerName ?? ""),
    // The API gives one number and doesn't say whether it's a support or DPS score.
    ...(score > 0 ? { combatPower: { score } } : {}),
  };
}

export const parseSiblings = (body: unknown): OfficialMember[] =>
  (Array.isArray(body) ? (body as Sibling[]) : [])
    .map(toMember)
    .filter((m): m is OfficialMember => !!m)
    .sort((a, b) => b.ilvl - a.ilvl);

export const parseProfile = (body: unknown): OfficialMember | null => toMember(body as Profile | null);

export class OfficialApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MESSAGES: Record<number, string> = {
  401: "The official API didn't accept the site's key",
  403: "The official API refused the request",
  429: "Too many lookups right now. Try again in a minute.",
  503: "The official API is under maintenance",
};

/** GET a path of the API; null when the character doesn't exist (the API answers 404 or an empty body). */
async function get(path: string, key: string, f: typeof fetch): Promise<unknown> {
  const res = await f(`${OFFICIAL_API}${path}`, { headers: { accept: "application/json", authorization: `bearer ${key}` }, signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new OfficialApiError(res.status, MESSAGES[res.status] ?? `The official API responded ${res.status}`);
  const text = await res.text();
  return text ? (JSON.parse(text) as unknown) : null;
}

export const fetchSiblings = async (name: string, key: string, f: typeof fetch = fetch) =>
  parseSiblings(await get(`/characters/${encodeURIComponent(name.trim())}/siblings`, key, f));

export const fetchProfile = async (name: string, key: string, f: typeof fetch = fetch) =>
  parseProfile(await get(`/armories/characters/${encodeURIComponent(name.trim())}/profiles`, key, f));

/** Combat power costs one request per character and the key allows 100 a minute for the whole site. */
export const MAX_PROFILES = 12;

/**
 * A character's roster on one region, highest item level first. Combat power is read for the top `MAX_PROFILES`;
 * a failed profile only leaves that character without combat power.
 */
export async function fetchOfficialRoster(region: RosterRegion, name: string, key: string, f: typeof fetch = fetch): Promise<RosterMember[]> {
  const members = (await fetchSiblings(name, key, f)).filter((m) => regionOfServer(m.server) === region);
  const out: RosterMember[] = members.map(({ server: _server, ...m }) => m);
  const queue = out.slice(0, MAX_PROFILES).map((_, i) => i);
  const worker = async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
      try {
        const profile = await fetchProfile(out[i].name, key, f);
        if (profile?.combatPower) out[i] = { ...out[i], combatPower: profile.combatPower };
      } catch (err) {
        if (err instanceof OfficialApiError && err.status === 429) queue.length = 0; // Out of quota: stop asking.
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return out;
}

/** One character on one region, or null when the API doesn't have it there. */
export async function fetchOfficialCharacter(region: RosterRegion, name: string, key: string, f: typeof fetch = fetch): Promise<RosterMember | null> {
  const profile = await fetchProfile(name, key, f);
  if (!profile || regionOfServer(profile.server) !== region) return null;
  const { server: _server, ...member } = profile;
  return member;
}
