/**
 * GET /api/profile?region=CE&name=Foo   a character's systems for the Armory, read from their lostark.bible page
 * GET /api/portrait?id=v2_..._9         their portrait, passed through so the page may measure it
 *
 * The character page only has ids. armoryTables.json has the English names, icons and texts that go with them, for every class. Anything
 * with an id it doesn't know (new in a patch) is left out.
 */
import { PORTRAIT_ID, PROFILE_VERSION, type GridFx, type Profile, type ProfileCore, type ProfileGem, type ProfileSkill, type ProfileStat } from "../src/lib/profile.ts";
import { ROSTER_ORIGIN, className, hydrate, isRegion, type RosterRegion } from "../src/lib/roster.ts";
import tablesJson from "./armoryTables.json" with { type: "json" };

interface Tables {
  /** Tripods are in order, three per tier. Their icons are all called tripod_tier_*. */
  skills: Record<string, [name: string, icon: string, tripods: ([name: string, icon: string] | 0)[]]>;
  /** Enlightenment nodes of Ark Passive. Columns 1 and 2 hold the two styles of a class, with a style itself in row 0. */
  nodes: Record<string, [name: string, icon: string, row: number, column: number]>;
  engravings: Record<string, [name: string, icon: string]>;
  titles: Record<string, [male: string, female?: string]>;
  /** Groups of skills that one gem can be for. */
  groups: Record<string, number[]>;
  /** Gems and Astrogems. */
  items: Record<string, [icon: string, grade: number]>;
  cores: Record<string, [slot: string, name: string, icon: string, grade: number, options: number[]]>;
  options: Record<string, string>;
  /** Astrogem effects: hundredths of a percent at each level. */
  grid: Record<string, [name: string, values: number[]]>;
}
const T = tablesJson as unknown as Tables;

interface Loadout {
  classification?: string;
  stats?: { type: number; value: number }[];
  battlePoint?: { parts?: { baseAttackPower?: number; mainStat?: number }[] };
  skills?: { id: number; level: number; tripods?: number[] }[];
  gems?: { id: number; effects?: { type: number; id: number; value: number }[] }[];
  engravings?: { id: number; grade: string; progress: number }[];
  items?: { slot: string; data?: { engravings?: { id: number; nodes: number }[]; stats?: { type: number; index: number; value: number }[] } }[];
  arkPassive?: { evolution?: { id: number; level: number }[]; enlightenment?: { id: number; level: number }[] } | null;
  arkGridCores?: { id: number; gems?: { id: number; corePoints: number; opts?: { id: number; level: number }[] }[] }[];
}
interface Header {
  class?: string;
  world?: string;
  ilvl?: number;
  combatPower?: { score?: number } | null;
  title?: { prefix?: number; gender?: string } | null;
  portrait?: { url?: string } | null;
}

const GRADES = ["common", "uncommon", "rare", "epic", "legendary", "relic", "ancient"];
/** An icon's file is in a folder (atlas) named after it, without its numbers. */
const icon = (name: string) => `efui_iconatlas/${name.startsWith("ark_passive") ? name.replace(/_\d+$/, "") : name.replace(/(_\d+)+$/, "")}/${name}.png`;
const percent = (hundredths: number) => `+${(hundredths / 100).toFixed(2)}%`;

/** In our own words. The rest have only their name and level. */
const ENGRAVING_TEXT: Record<string, string> = {
  Adrenaline: "Using skills raises Atk. Power, stacking up to 6 times. At max stacks, Crit Rate goes up too.",
  "Raid Captain": "Outgoing Damage goes up with part of your basic Move Speed bonus.",
  "Keen Blunt Weapon": "Crit Damage goes up, but attacks have a chance to deal less Damage.",
  Grudge: "More Damage to Boss or above monsters, but Incoming Damage goes up.",
  "Master Brawler": "Frontal Attack Damage goes up.",
  "Cursed Doll": "Atk. Power goes up, but you receive less healing.",
  "Ambush Master": "Back Attack Damage goes up.",
  "Super Charge": "Charge skills charge faster and deal more Damage.",
  "Hit Master": "Attacks that are not Frontal or Back Attacks deal more Damage.",
};
const STAT_TEXT = {
  Crit: "Crit affects your chance to land a critical hit.",
  Specialization: "Specialization affects your class-specific effects and Awakening Skill Damage.",
  Swiftness: "Swiftness affects Atk. Speed, Move Speed and Cooldown.",
  Prowess: "Prowess affects Outgoing Damage and ally Atk. Power enhancement.",
};
/** The Ark Passive stats: Evolution node and icon. Prowess comes with Part 2. */
const STAT_NODES = [
  ["Crit", 1010100, 1],
  ["Specialization", 1010200, 2],
  ["Swiftness", 1010400, 4],
  ["Prowess", 0, 26],
] as const;
/** The points that switch on a core's options, in order. */
const CORE_STEPS = [10, 14, 17, 18, 19, 20];
const GRID_NAMES: Record<string, string> = { "Ally Damage Enh.": "Ally Damage", "Ally Attack Enh.": "Ally Attack" };

/** What their numbers are called in the loadout's stats and on items, in hundredths of a percent. */
const ADDITIONAL_DAMAGE = 50;
const CRIT_RATE = 74;
const CRIT_DAMAGE = 76;
/** Crit for 1% Crit Rate at level 70. */
const CRIT_PER_PERCENT = 27.944;
/** Ark Passive nodes that raise Crit Rate: percent per level. With these, the totals of characters without other sources add up exactly. */
const CRIT_NODES = [
  [1020300, 4], // Keen Sense
  [1030300, 10], // Strike
  [1030200, 12], // Zealous Smite
] as const;
/**
 * Engravings that change crit, in percent: with all epic books, for each level after that (4 legendary, then 4 relic), and for each level
 * of the Ability Stone. lostark.bible's totals don't have them.
 */
const CRIT_ENGRAVINGS: Record<string, { rate?: [base: number, level: number, stone: number[]]; damage?: [base: number, level: number, stone: number[]] }> = {
  Adrenaline: { rate: [8, 1.5, []] },
  "Precise Dagger": { rate: [15, 0.75, [3, 3.75, 5.25, 6]], damage: [-6, 0, []] },
  "Keen Blunt Weapon": { damage: [36, 2, [7.5, 9.4, 13.2, 15]] },
};
function engravingCrit(list: Profile["engravings"], kind: "rate" | "damage"): number {
  return list.reduce((sum, e) => {
    const effect = CRIT_ENGRAVINGS[e.name]?.[kind];
    // No level means the whole grade is done.
    const level = e.grade === "relic" ? 4 + (e.level ?? 4) : e.grade === "legendary" ? (e.level ?? 4) : e.grade === "epic" && !e.level ? 0 : undefined;
    if (!effect || level === undefined) return sum;
    return sum + effect[0] + effect[1] * level + (effect[2][e.slot - 1] ?? 0);
  }, 0);
}
/** The bracelet effect with 3.5% Additional Damage. */
const BRACELET_ADDITIONAL = 11043;
const ITEM_NAMES: Record<string, string> = { weapon: "Weapon", neck: "Necklace", ear1: "Earrings", ear2: "Earrings", finger1: "Rings", finger2: "Rings", bracelet: "Bracelet" };

/** A total in percent with its sources. What we can't place is "Other", so the sources always add up to the total. */
function total(l: Loadout, name: string, type: number, base: number, engraved: number, known: [string, number][], text: string): ProfileStat[] {
  const raw = l.stats?.find((s) => s.type === type)?.value;
  if (raw === undefined) return [];
  // Additional Damage counts from 100%.
  const value = base + raw / 100 - (type === ADDITIONAL_DAMAGE ? 100 : 0);
  const from = new Map<string, number>();
  const add = (source: string, percent: number) => from.set(source, (from.get(source) ?? 0) + percent);
  for (const [source, percent] of known) add(source, percent);
  for (const item of l.items ?? []) for (const s of item.data?.stats ?? []) if (ITEM_NAMES[item.slot] && s.type === 2 && s.index === type) add(ITEM_NAMES[item.slot], s.value / 100);
  if (type === ADDITIONAL_DAMAGE && l.items?.some((i) => i.slot === "bracelet" && i.data?.stats?.some((s) => s.type === 3 && s.index === BRACELET_ADDITIONAL))) add("Bracelet", 3.5);
  const other = value - [...from.values()].reduce((sum, x) => sum + x, 0);
  // Less is rounding.
  if (Math.abs(other) >= 0.05) add("Other", other);
  const round = (x: number) => Math.round(x * 100) / 100;
  if (engraved) add("Engravings", engraved);
  return [{ name, value: round(value + engraved), text, sources: [...from].filter(([, x]) => x).sort((a, b) => Number(a[0] === "Other") - Number(b[0] === "Other") || b[1] - a[1]).map(([source, x]) => [source, round(x)]) }];
}

function stats(l: Loadout, gridFx: GridFx[], engraved: Profile["engravings"]): ProfileStat[] {
  const of = (type: number) => l.stats?.find((s) => s.type === type)?.value ?? 0;
  const parts = l.battlePoint?.parts ?? [];
  const attack = parts.find((p) => p?.baseAttackPower)?.baseAttackPower;
  const [main, mainName] = ([[of(3), "Strength"], [of(4), "Dexterity"], [of(5), "Intelligence"]] as [number, string][]).reduce((a, b) => (b[0] > a[0] ? b : a));
  const passive = CRIT_NODES.reduce((sum, [id, each]) => sum + (l.arkPassive?.evolution?.find((e) => e.id === id)?.level ?? 0) * each, 0);
  const grid = parseFloat(gridFx.find(([name]) => name === "Additional Damage")?.[2] ?? "0");
  return [
    ...(main ? [{ name: mainName, value: main, text: "The class's main stat. Raises Atk. Power." }] : []),
    ...(attack ? [{ name: "Attack Power", value: Math.round(attack), text: "The base value for calculating Damage to foes." }] : []),
    { name: "Crit", value: of(15), text: STAT_TEXT.Crit },
    { name: "Specialization", value: of(16), text: STAT_TEXT.Specialization },
    { name: "Swiftness", value: of(18), text: STAT_TEXT.Swiftness },
    { name: "Prowess", value: 0, text: STAT_TEXT.Prowess },
    ...total(l, "Crit Rate", CRIT_RATE, 0, engravingCrit(engraved, "rate"), [["Crit stat", of(15) / CRIT_PER_PERCENT], ["Ark Passive", passive]], `${engraved.some((e) => e.name === "Adrenaline") ? "Adrenaline at max stacks. " : ""}Without party buffs and bonuses on single skills.`),
    ...total(l, "Crit Damage", CRIT_DAMAGE, 200, engravingCrit(engraved, "damage"), [["Base", 200]], "Without party buffs and bonuses on single skills."),
    ...total(l, "Additional Damage", ADDITIONAL_DAMAGE, 0, 0, [["Ark Grid", grid]], "Without party buffs and bonuses on single skills."),
  ];
}

/** Levels an Ability Stone adds for this many successes. */
const stoneLevel = (nodes: number) => (nodes >= 10 ? 4 : nodes >= 9 ? 3 : nodes >= 7 ? 2 : nodes >= 6 ? 1 : 0);

function engravings(l: Loadout): Profile["engravings"] {
  const stone = l.items?.find((i) => i.slot === "ability_stone")?.data?.engravings ?? [];
  return (l.engravings ?? []).flatMap((e) => {
    const known = T.engravings[e.id];
    if (!known) return [];
    // Grades go 1 to 5 (relic); five books of the next grade up are one level in it.
    const grade = Number(String(e.grade).slice(-1));
    const books = Math.floor((e.progress || 0) / 5);
    const at = grade >= 5 ? { grade: "relic", level: 4 } : books > 0 ? { grade: GRADES[grade + 1], level: books } : { grade: GRADES[grade] ?? "common" };
    const nodes = stone.find((s) => s.id % 1000 === e.id % 1000)?.nodes ?? 0;
    const text = ENGRAVING_TEXT[known[0]];
    return [{ name: known[0], icon: icon(known[1]), ...at, slot: stoneLevel(nodes), ...(text && { text }) }];
  });
}

/** The style picked in Enlightenment, and the five nodes that belong to it: its own column, and the one on its outer side. */
function style(l: Loadout): Profile["style"] {
  const main = l.arkPassive?.enlightenment?.find((n) => T.nodes[n.id]?.[2] === 0);
  if (!main) return undefined;
  const family = Math.floor(main.id / 10000);
  const column = T.nodes[main.id][3];
  const side = column === 1 ? 0 : 3;
  const rest = Object.entries(T.nodes)
    .filter(([id, n]) => Math.floor(Number(id) / 10000) === family && n[2] > 0 && (n[3] === column || n[3] === side))
    .map(([, n]) => n)
    .sort((a, b) => a[2] - b[2] || Number(a[3] === side) - Number(b[3] === side));
  const nodes = [T.nodes[main.id], ...rest].map(([name, file]) => ({ name, icon: icon(file) }));
  const points = STAT_NODES.map(([name, id, file]) => ({
    name,
    icon: icon(`ark_passive_evolution_${file}`),
    points: l.arkPassive?.evolution?.find((e) => e.id === id)?.level ?? 0,
    text: STAT_TEXT[name],
  }));
  return { ...nodes[0], nodes, points };
}

function arkGrid(l: Loadout): Pick<Profile, "cores" | "gridFx"> {
  const totals = new Map<number, number>();
  const cores = (l.arkGridCores ?? []).flatMap((c): ProfileCore[] => {
    const known = T.cores[c.id];
    if (!known) return [];
    const [slot, name, file, grade, options] = known;
    const order = slot[0] === "O";
    const gems = (c.gems ?? []).flatMap((g) => {
      const item = T.items[g.id];
      if (!item) return [];
      const fx = (g.opts ?? []).flatMap((o): GridFx[] => {
        const effect = T.grid[o.id];
        const value = effect?.[1][o.level - 1];
        if (value === undefined) return [];
        totals.set(o.id, (totals.get(o.id) ?? 0) + o.level);
        return [[GRID_NAMES[effect[0]] ?? effect[0], o.level, percent(value)]];
      });
      return [{ icon: icon(item[0]), grade: GRADES[item[1]], points: g.corePoints || 0, fx }];
    });
    return [
      {
        type: order ? "Order" : "Chaos",
        planet: slot.slice(1),
        name,
        ...(order && { number: (Math.floor((c.id % 10000) / 1000) % 3) + 1 }),
        points: gems.reduce((sum, g) => sum + g.points, 0),
        icon: icon(file),
        grade: GRADES[grade],
        options: options.map((id, i) => [CORE_STEPS[i], T.options[id] ?? ""]),
        gems,
      },
    ];
  });
  const gridFx = [...totals].map(([id, level]): GridFx => {
    const [name, values] = T.grid[id];
    return [GRID_NAMES[name] ?? name, level, percent(values[Math.min(level, values.length) - 1])];
  });
  const place = (c: ProfileCore) => (c.type === "Order" ? 0 : 3) + ["Sun", "Moon", "Star"].indexOf(c.planet);
  return { cores: cores.sort((a, b) => place(a) - place(b)), gridFx };
}

/** Gem effects: on one skill, or on a group of them. */
const DAMAGE = [5, 34];
const COOLDOWN = [27, 35];

/** Tier 4 gems don't all have their level in their id, but it follows from what they do. */
function gemLevel(id: number, kind: "damage" | "cooldown", value: number): number {
  const level = /^650[49]/.test(String(id)) ? (kind === "damage" ? value / 400 - 1 : value / 200 - 2) : Number(String(id).slice(5, 7));
  return Math.min(10, Math.max(1, Math.round(level)));
}

function skills(l: Loadout): ProfileSkill[] {
  const gem = (skill: number, kind: "damage" | "cooldown"): ProfileGem | undefined => {
    const [single, group] = kind === "damage" ? DAMAGE : COOLDOWN;
    const all = (l.gems ?? []).flatMap((g) => (g.effects?.[0] ? [{ id: g.id, effect: g.effects[0] }] : []));
    const g = all.find((x) => x.effect.type === single && x.effect.id === skill) ?? all.find((x) => x.effect.type === group && T.groups[x.effect.id]?.includes(skill));
    const item = g && T.items[g.id];
    return item && { level: gemLevel(g.id, kind, g.effect.value), icon: icon(item[0]), percent: g.effect.value / 100 };
  };
  return (l.skills ?? []).flatMap((s) => {
    const known = T.skills[s.id];
    if (!known?.[0] || !s.tripods?.length) return [];
    const damage = gem(s.id, "damage");
    const cooldown = gem(s.id, "cooldown");
    const tripods = s.tripods.flatMap((slot, tier) => {
      const t = known[2][tier * 3 + slot - 1];
      return t ? [{ name: t[0], icon: icon(`tripod_tier_${t[1]}`), slot }] : [];
    });
    return [{ name: known[0], icon: icon(known[1]), level: s.level, tripods, ...(damage && { damage }), ...(cooldown && { cooldown }) }];
  });
}

/** Reads a lostark.bible character page's data. Null when it has no character. */
export function parseProfile(body: unknown, name: string): Profile | { redirect: string } | null {
  const b = body as { type?: string; location?: string; nodes?: ({ data?: unknown[] } | null)[] };
  if (b?.type === "redirect" && typeof b.location === "string") return { redirect: b.location };
  let header: Header | undefined;
  let loadouts: Loadout[] = [];
  for (const node of b?.nodes ?? []) {
    if (!Array.isArray(node?.data)) continue;
    const root = hydrate(node.data) as { header?: Header; loadouts?: Loadout[] } | undefined;
    if (root?.header) header = root.header;
    if (Array.isArray(root?.loadouts)) loadouts = root.loadouts;
  }
  if (!header) return null;
  // What they last raided with, rather than what they wear in Chaos Dungeons.
  const l = loadouts.find((x) => x?.classification === "most_recent_raid") ?? loadouts[0] ?? {};
  const grid = arkGrid(l);
  const engraved = engravings(l);
  const title = T.titles[header.title?.prefix ?? -1];
  const portrait = header.portrait?.url?.match(/^https:\/\/character-cdn\.ags\.lol\/([^/?#]+)\.webp$/)?.[1];
  const score = Number(header.combatPower?.score);
  return {
    name,
    className: className(String(header.class ?? "")),
    server: String(header.world ?? ""),
    ...(title && { title: (header.title?.gender === "female" && title[1]) || title[0] }),
    ilvl: Math.round((Number(header.ilvl) || 0) * 100) / 100,
    ...(score > 0 && { combatPower: score }),
    ...(portrait && PORTRAIT_ID.test(portrait) && { portrait }),
    stats: l.stats?.length ? stats(l, grid.gridFx, engraved) : [],
    engravings: engraved,
    style: style(l),
    ...grid,
    skills: skills(l),
  };
}

const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", accept: "application/json" };

class TooFast extends Error {}

/** Null when the character isn't on lostark.bible. */
export async function fetchProfile(region: RosterRegion, name: string, f: typeof fetch = fetch): Promise<Profile | null> {
  let path = `/character/${region}/${encodeURIComponent(name)}`;
  let shown = name;
  for (let hop = 0; hop < 3; hop++) {
    const res = await f(`${ROSTER_ORIGIN}${path}/__data.json`, { headers: HEADERS });
    if (res.status === 404) return null;
    if (res.status === 429) throw new TooFast("lostark.bible is busy. Try again in a minute.");
    if (!res.ok) throw new Error(`lostark.bible responded ${res.status}`);
    const parsed = parseProfile(await res.json(), shown);
    if (!parsed || !("redirect" in parsed)) return parsed;
    if (!parsed.redirect.startsWith("/character/")) return null;
    path = parsed.redirect.replace(/\/$/, "");
    shown = decodeURIComponent(path.split("/").pop() ?? shown);
  }
  throw new Error("Too many redirects");
}

type Wait = { waitUntil: (p: Promise<unknown>) => void };

/** Cloudflare's cache, so many visitors opening the same character ask the other site once. There is none on the dev server. */
async function cached(key: string, ctx: Wait, make: () => Promise<Response>): Promise<Response> {
  const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
  const hit = await cache?.match(key);
  if (hit) return hit;
  const res = await make();
  if (cache && res.ok) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

const json = (body: unknown, status: number, maxAge: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store" },
  });

export async function handleProfile(request: Request, ctx: Wait): Promise<Response> {
  const url = new URL(request.url);
  const region = url.searchParams.get("region")?.toUpperCase();
  const name = url.searchParams.get("name")?.trim() ?? "";
  if (!isRegion(region) || !name || name.length > 32) return json({ error: "Pick a region and enter a character name" }, 400, 0);
  const key = `${url.origin}/api/profile?region=${region}&name=${encodeURIComponent(name.toLowerCase())}&v=${PROFILE_VERSION}`;
  return cached(key, ctx, async () => {
    try {
      const profile = await fetchProfile(region, name);
      return profile ? json({ profile }, 200, 1800) : json({ error: `${name} isn't on lostark.bible for ${region} yet` }, 404, 60);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : "Lookup failed" }, err instanceof TooFast ? 429 : 502, 0);
    }
  });
}

export async function handlePortrait(request: Request, ctx: Wait): Promise<Response> {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  if (!PORTRAIT_ID.test(id)) return json({ error: "Not a portrait" }, 400, 0);
  return cached(`${url.origin}/api/portrait?id=${id}`, ctx, async () => {
    const res = await fetch(`https://character-cdn.ags.lol/${id}.webp`, { headers: { "user-agent": HEADERS["user-agent"] } });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) return json({ error: "No such portrait" }, 404, 60);
    // A new portrait gets a new id, so this one never changes.
    return new Response(res.body, { headers: { "content-type": "image/webp", "cache-control": "public, max-age=604800, immutable" } });
  });
}
