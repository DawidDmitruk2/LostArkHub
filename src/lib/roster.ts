/** Looks up a character's roster on lostark.bible (via its SvelteKit `__data.json` endpoint). */

export const ROSTER_ORIGIN = "https://lostark.bible";
export const ROSTER_REGIONS = ["NA", "CE"] as const;
export type RosterRegion = (typeof ROSTER_REGIONS)[number];

export interface RosterMember {
  name: string;
  className: string;
  ilvl: number;
  /** lostark.bible combat power; `support` when it's a support score (shown green there, DPS red). */
  combatPower?: { score: number; support?: boolean; estimate?: boolean };
  /** For classes that can play either role: best combat power seen per role, and the role played most recently. */
  cpByRole?: { dps?: number; support?: number };
  role?: "dps" | "support";
}

/** Classes that can be played as support or DPS. */
export const FLEX_CLASSES = new Set(["Paladin", "Valkyrie", "Bard", "Artist"]);

type CpRaw = { id?: number; score?: number } | null | undefined;

/**
 * Per-role combat power from a character page (`/character/<region>/<name>/__data.json`): the current loadout's
 * score and role, the max ever seen, and every saved loadout. lostark.bible ids: 1 = DPS, 2 = support.
 */
export function parseCharacterCp(body: unknown): { cpByRole: { dps?: number; support?: number }; role?: "dps" | "support" } | null {
  const b = body as { nodes?: ({ data?: unknown[] } | null)[] };
  const scores: CpRaw[] = [];
  let current: CpRaw;
  for (const node of b?.nodes ?? []) {
    if (!Array.isArray(node?.data)) continue;
    const root = hydrate(node.data) as { header?: { combatPower?: CpRaw; maxCombatPower?: CpRaw }; loadouts?: { combatPower?: CpRaw }[] } | undefined;
    if (root?.header?.combatPower) {
      current = root.header.combatPower;
      scores.push(root.header.combatPower, root.header.maxCombatPower);
    }
    if (Array.isArray(root?.loadouts)) for (const l of root.loadouts) scores.push(l?.combatPower);
  }
  const cpByRole: { dps?: number; support?: number } = {};
  for (const c of scores) {
    const score = Number(c?.score);
    if (!(score > 0) || (c?.id !== 1 && c?.id !== 2)) continue;
    const role = c.id === 2 ? "support" : "dps";
    cpByRole[role] = Math.max(cpByRole[role] ?? 0, score);
  }
  if (!cpByRole.dps && !cpByRole.support) return null;
  return { cpByRole, ...(current?.id === 1 || current?.id === 2 ? { role: current.id === 2 ? ("support" as const) : ("dps" as const) } : {}) };
}

export interface RosterPayload {
  region: RosterRegion;
  name: string;
  members: RosterMember[];
}

/** lostark.bible class ids -> in-game names. */
const CLASS_NAMES: Record<string, string> = {
  berserker: "Berserker",
  destroyer: "Destroyer",
  warlord: "Gunlancer",
  holyknight: "Paladin",
  berserker_female: "Slayer",
  holyknight_female: "Valkyrie",
  arcana: "Arcanist",
  summoner: "Summoner",
  bard: "Bard",
  elemental_master: "Sorceress",
  battle_master: "Wardancer",
  infighter: "Scrapper",
  force_master: "Soulfist",
  lance_master: "Glaivier",
  battle_master_male: "Striker",
  infighter_male: "Breaker",
  blade: "Deathblade",
  demonic: "Shadowhunter",
  reaper: "Reaper",
  soul_eater: "Souleater",
  hawk_eye: "Sharpshooter",
  devil_hunter: "Deadeye",
  blaster: "Artillerist",
  scouter: "Machinist",
  devil_hunter_female: "Gunslinger",
  yinyangshi: "Artist",
  weather_artist: "Aeromancer",
  alchemist: "Wildsoul",
  dimension_master: "Dimensionalist",
  dragon_human: "Guardian Knight",
  dragon_knight: "Guardian Knight",
};

export const className = (id: string) =>
  CLASS_NAMES[id] ?? id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export const isRegion = (v: unknown): v is RosterRegion => ROSTER_REGIONS.includes(v as RosterRegion);

/** Resolve SvelteKit's index-encoded ("devalue") node data for plain objects and arrays. */
export function hydrate(values: unknown[]): unknown {
  const seen = new Map<number, unknown>();
  const get = (i: number): unknown => {
    if (i < 0) return undefined;
    if (seen.has(i)) return seen.get(i);
    const v = values[i];
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      seen.set(i, out);
      for (const j of v) out.push(typeof j === "number" ? get(j) : undefined);
      return out;
    }
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      seen.set(i, out);
      for (const [k, j] of Object.entries(v)) out[k] = typeof j === "number" ? get(j) : undefined;
      return out;
    }
    seen.set(i, v);
    return v;
  };
  return get(0);
}

type Parsed = { redirect: string } | { members: RosterMember[] };

/** Parse a `/character/<region>/<name>/roster/__data.json` response. */
export function parseRoster(body: unknown): Parsed {
  const b = body as { type?: string; location?: string; nodes?: { data?: unknown[] }[] };
  if (b?.type === "redirect" && typeof b.location === "string") return { redirect: b.location };
  for (const node of b?.nodes ?? []) {
    if (!Array.isArray(node?.data)) continue;
    const root = hydrate(node.data) as { roster?: unknown } | undefined;
    if (!root || !Array.isArray(root.roster)) continue;
    type Raw = { name: string; class: string; ilvl: number; combatPower?: { id?: number; score?: number }; combatPowerIsEstimate?: boolean };
    const members = root.roster
      .filter((m): m is Raw => !!m && typeof m.name === "string")
      .map((m): RosterMember => {
        const score = Number(m.combatPower?.score);
        return {
          name: m.name,
          className: className(String(m.class ?? "")),
          ilvl: Number(m.ilvl) || 0,
          ...(score > 0
            ? { combatPower: { score, ...(m.combatPower?.id === 2 ? { support: true } : {}), ...(m.combatPowerIsEstimate ? { estimate: true } : {}) } }
            : {}),
        };
      })
      .sort((a, b) => b.ilvl - a.ilvl);
    return { members };
  }
  return { members: [] };
}

const dataUrl = (path: string) => `${ROSTER_ORIGIN}${path.replace(/\/$/, "")}/roster/__data.json`;

/** Fetch and parse a roster, following lostark.bible's name-capitalisation redirects. */
export async function fetchRoster(region: RosterRegion, name: string, f: typeof fetch = fetch): Promise<RosterMember[]> {
  let path = `/character/${region}/${encodeURIComponent(name.trim())}`;
  for (let hop = 0; hop < 3; hop++) {
    const res = await f(dataUrl(path), { headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", accept: "application/json" } });
    if (res.status === 403) throw new Error("lostark.bible refused the lookup from this server. Add characters by hand for now.");
    if (!res.ok) throw new Error(`lostark.bible responded ${res.status}`);
    const parsed = parseRoster(await res.json());
    if ("redirect" in parsed) {
      path = parsed.redirect;
      continue;
    }
    return withRoleCp(region, parsed.members, f);
  }
  throw new Error("Too many redirects");
}

/** For support-capable classes, read each character page to get combat power per role (best effort, 4 at a time). */
async function withRoleCp(region: RosterRegion, members: RosterMember[], f: typeof fetch): Promise<RosterMember[]> {
  const out = [...members];
  const queue = out.map((_, i) => i).filter((i) => FLEX_CLASSES.has(out[i].className));
  const worker = async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
      try {
        const res = await f(`${ROSTER_ORIGIN}/character/${region}/${encodeURIComponent(out[i].name)}/__data.json`, {
          headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", accept: "application/json" },
        });
        if (!res.ok) continue;
        const cp = parseCharacterCp(await res.json());
        if (cp) out[i] = { ...out[i], ...cp };
      } catch {
        /* keep the roster value */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
  return out;
}

/**
 * Parse text copied from a lostark.bible roster page (Ctrl+A, Ctrl+C). Each character shows up as its
 * name followed by its item level; class isn't part of the copied text.
 */
export function parsePastedRoster(text: string): RosterMember[] {
  const tokens = text.split(/[\n\t]+/).map((t) => t.trim()).filter(Boolean);
  const seen = new Map<string, RosterMember>();
  for (let i = 0; i < tokens.length - 1; i++) {
    const name = tokens[i];
    const level = tokens[i + 1].replace(/,/g, "");
    if (!/^\p{L}{2,16}$/u.test(name) || !/^\d{3,4}(\.\d+)?$/.test(level)) continue;
    const ilvl = Number(level);
    if (ilvl < 250 || ilvl > 2000) continue;
    const key = name.toLowerCase();
    if (!seen.has(key)) seen.set(key, { name, className: "", ilvl });
  }
  return [...seen.values()].sort((a, b) => b.ilvl - a.ilvl);
}

/** A character's lostark.bible page. */
export const characterPageUrl = (region: RosterRegion, name: string) => `${ROSTER_ORIGIN}/character/${region}/${encodeURIComponent(name.trim())}`;

export const rosterPageUrl = (region: RosterRegion, name: string) =>
  `${ROSTER_ORIGIN}/character/${region}/${encodeURIComponent(name.trim())}/roster`;

/** Parse a single character page: class, item level and combat power (per role for support-capable classes). */
export function parseCharacter(body: unknown, name: string): RosterMember | { redirect: string } | null {
  const b = body as { type?: string; location?: string; nodes?: ({ data?: unknown[] } | null)[] };
  if (b?.type === "redirect" && typeof b.location === "string") return { redirect: b.location };
  for (const node of b?.nodes ?? []) {
    if (!Array.isArray(node?.data)) continue;
    const root = hydrate(node.data) as { header?: { class?: unknown; ilvl?: unknown; combatPower?: CpRaw } | null } | undefined;
    const h = root?.header;
    if (!h) continue;
    const cls = className(String(h.class ?? ""));
    const score = Number(h.combatPower?.score);
    const member: RosterMember = {
      name,
      className: cls,
      ilvl: Number(h.ilvl) || 0,
      ...(score > 0 ? { combatPower: { score, ...(h.combatPower?.id === 2 ? { support: true } : {}) } } : {}),
    };
    const cp = FLEX_CLASSES.has(cls) ? parseCharacterCp(body) : null;
    return cp ? { ...member, ...cp } : member;
  }
  return null;
}

/** Look up one character on lostark.bible. Returns null when it doesn't exist there (or was never looked up). */
export async function fetchCharacter(region: RosterRegion, name: string, f: typeof fetch = fetch): Promise<RosterMember | null> {
  let path = `/character/${region}/${encodeURIComponent(name.trim())}`;
  let shown = name.trim();
  for (let hop = 0; hop < 3; hop++) {
    const res = await f(`${ROSTER_ORIGIN}${path}/__data.json`, { headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", accept: "application/json" } });
    if (res.status === 403) throw new Error("lostark.bible refused the lookup from this server");
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`lostark.bible responded ${res.status}`);
    const parsed = parseCharacter(await res.json(), shown);
    if (parsed && "redirect" in parsed) {
      path = parsed.redirect.replace(/\/$/, "");
      shown = decodeURIComponent(path.split("/").pop() ?? shown);
      continue;
    }
    return parsed;
  }
  throw new Error("Too many redirects");
}
