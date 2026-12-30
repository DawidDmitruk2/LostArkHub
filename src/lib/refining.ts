/**
 * Refining (연마) effects of Tier 4 Ancient gear, from Smilegate's official Korean probability page, December 23, 2026:
 * https://m-lostark.game.onstove.com/Probability/장비, 장신구 연마
 *
 * Refining always succeeds: +5 item level and one new effect line, up to 5. A line can then be converted (rerolled).
 */
import { pick, type Rng } from "./infusion";

export const MAX_REFINE = 5;
export const SPARK_CHANCE = 0.05;
/** Ancient gear before refining. */
export const ANCIENT_ILVL = 1800;

export type GearKind = "weapon" | "armor" | "artifact" | "accessory";
export const GEAR: { id: GearKind; name: string; slots: string }[] = [
  { id: "weapon", name: "Weapons", slots: "Weapon, Vambraces" },
  { id: "armor", name: "Armor", slots: "Helm, Pauldrons, Chestpiece, Pants, Gloves, Belt" },
  { id: "artifact", name: "Artifacts", slots: "Halidom, Sigil" },
  { id: "accessory", name: "Accessories", slots: "Necklace, Earrings, Rings, Bracelet" },
];

export interface Effect {
  name: string;
  chance: number;
  /** Lowest, highest, and Spark value. */
  range: [number, number, number];
  percent?: true;
}

type Row = [name: string, chance: number, strong: [number, number, number], weak: [number, number, number], percent?: true];
const NORMAL: Row[] = [
  ["Weapon Power", 0.05, [0.3, 0.6, 0.9], [0.1, 0.2, 0.3], true],
  ["Base Attack Power", 0.08, [600, 1200, 1800], [200, 400, 600]],
  ["Strength / Dexterity / Intelligence", 0.12, [3900, 7800, 11700], [1300, 2600, 3900]],
  ["Max MP", 0.25, [9, 24, 36], [3, 8, 12]],
  ["Max HP", 0.25, [500, 1000, 1500], [160, 330, 500]],
  ["Stagger Damage", 0.25, [0.17, 0.33, 0.5], [0.05, 0.11, 0.17], true],
];
const SPECIAL: Row[] = [
  ["", 0.05, [15, 30, 45], [5, 10, 15]],
  ["Weapon Power", 0.08, [0.4, 0.8, 1.2], [0.13, 0.26, 0.4], true],
  ["Base Attack Power", 0.12, [600, 1200, 1800], [200, 400, 600]],
  ["Max MP", 0.25, [19, 48, 72], [6, 16, 24]],
  ["Max HP", 0.25, [1000, 2000, 3000], [330, 660, 1000]],
  ["Stagger Damage", 0.25, [0.33, 0.67, 1], [0.11, 0.22, 0.33], true],
];

/** Lines 3 and 5 can roll a special effect: Maximization on weapons and armor, Proficiency on artifacts and accessories. */
export const isSpecialLine = (line: number) => line === 2 || line === 4;

/** What the special effects do, checked against mokoko.co.kr/wiki/전투-특성. The names are our translations of 극대화 and 숙련도. */
export const EFFECT_INFO: Record<string, { what: string; support: string; note: string }> = {
  Maximization: {
    what: "Gives your hits a chance to deal more: both your minimum and maximum damage go up.",
    support: "On supports it becomes Protection: allies you protect or shield deal more damage.",
    note: "There's no official English name yet, so this is a translation.",
  },
  Proficiency: {
    what: "Raises your minimum damage, so your weakest hits get stronger. If it ends up above your maximum damage, 25% of the excess is added to the maximum.",
    support: "On supports it becomes Stigmata: targets you brand have less resistance to crits and crit damage.",
    note: "There's no official English name yet, so this is a translation. It isn't Prowess, the combat stat.",
  },
};

/** What a line (0-4) can roll, best effect first. */
export function effectsFor(gear: GearKind, line: number): Effect[] {
  const strong = gear === "weapon" || gear === "artifact";
  const special = gear === "weapon" || gear === "armor" ? "Maximization" : "Proficiency";
  return (isSpecialLine(line) ? SPECIAL : NORMAL).map(([name, chance, a, b, percent]) => ({ name: name || special, chance, range: strong ? a : b, ...(percent && { percent }) }));
}

export interface RefineLine {
  /** Index in effectsFor(gear, line). */
  effect: number;
  value: number;
  /** Once a line has Spark it always rolls the top value. */
  spark: boolean;
}

export interface Piece {
  gear: GearKind;
  lines: RefineLine[];
  /** Tuning Stone uses. */
  conversions: number;
}

export const newPiece = (gear: GearKind): Piece => ({ gear, lines: [], conversions: 0 });

/** Without Spark the value is one of the 6 edges of the range cut in 5, cut off (not rounded) to 2 decimals or a whole number. */
export function valueAt(e: Effect, edge: number): number {
  const [low, high] = e.range;
  const v = low + ((high - low) * edge) / 5;
  return e.percent ? Math.floor(v * 100 + 1e-6) / 100 : Math.floor(v + 1e-6);
}

function roll(gear: GearKind, line: number, sparked: boolean, rng: Rng): RefineLine {
  const effects = effectsFor(gear, line);
  const effect = pick(effects, rng);
  const spark = sparked || rng() < SPARK_CHANCE;
  return { effect, spark, value: spark ? effects[effect].range[2] : valueAt(effects[effect], Math.min(5, Math.floor(rng() * 6))) };
}

export const refine = (p: Piece, rng: Rng = Math.random): Piece =>
  p.lines.length >= MAX_REFINE ? p : { ...p, lines: [...p.lines, roll(p.gear, p.lines.length, false, rng)] };

/** The game locks a line that has Spark and the best effect. */
export const isFinished = (l: RefineLine) => l.spark && l.effect === 0;

export function convert(p: Piece, line: number, rng: Rng = Math.random): Piece {
  const old = p.lines[line];
  if (!old || isFinished(old)) return p;
  return { ...p, conversions: p.conversions + 1, lines: p.lines.map((l, i) => (i === line ? roll(p.gear, line, old.spark, rng) : l)) };
}

/** Convert a line until it has the wanted effect (and Spark, if asked), at most `limit` times. */
export function convertUntil(p: Piece, line: number, effect: number, spark: boolean, limit = 10_000, rng: Rng = Math.random): Piece {
  for (let i = 0; i < limit; i++) {
    const l = p.lines[line];
    if (!l || (l.effect === effect && (l.spark || !spark)) || isFinished(l)) break;
    p = convert(p, line, rng);
  }
  return p;
}

/** Average conversions to reach an effect, starting from a line without it. With Spark both must land, and Spark stays once it does. */
export function averageConversions(chance: number, spark: boolean): number {
  if (!spark) return 1 / chance;
  const s = SPARK_CHANCE;
  // Wait for the later of the two; every roll after Spark still needs the right effect.
  return 1 / s + (1 - chance) / chance;
}

/** Every piece in the refining menu, in the game's order. */
export const PIECES: { name: string; icon: string; gear: GearKind }[] = [
  { name: "Weapon", icon: "weapon", gear: "weapon" },
  { name: "Vambraces", icon: "vambraces", gear: "weapon" },
  { name: "Helm", icon: "helm", gear: "armor" },
  { name: "Pauldrons", icon: "pauldrons", gear: "armor" },
  { name: "Chestpiece", icon: "chest", gear: "armor" },
  { name: "Belt", icon: "belt", gear: "armor" },
  { name: "Pants", icon: "pants", gear: "armor" },
  { name: "Gloves", icon: "gloves", gear: "armor" },
  { name: "Halidom", icon: "halidom", gear: "artifact" },
  { name: "Sigil", icon: "sigil", gear: "artifact" },
  { name: "Necklace", icon: "necklace", gear: "accessory" },
  { name: "Earring 1", icon: "earring", gear: "accessory" },
  { name: "Earring 2", icon: "earring", gear: "accessory" },
  { name: "Ring 1", icon: "ring", gear: "accessory" },
  { name: "Ring 2", icon: "ring", gear: "accessory" },
  { name: "Bracelet", icon: "bracelet", gear: "accessory" },
];

/** Gold per refine and per conversion. Accessories are from Smilegate's guide, the rest from Korean players (via loadex.pages.dev). */
export const REFINE_COST: Record<GearKind, { refine: number; convert: number }> = {
  weapon: { refine: 15000, convert: 1000 },
  armor: { refine: 4500, convert: 300 },
  artifact: { refine: 15000, convert: 1000 },
  accessory: { refine: 4500, convert: 300 },
};

/** The game's text colour for a value: 4 Spark, 3 the highest without it, 2 second highest, else 1. */
export function valueTier(e: Effect, l: RefineLine): 1 | 2 | 3 | 4 {
  if (l.spark) return 4;
  return l.value >= valueAt(e, 5) ? 3 : l.value >= valueAt(e, 4) ? 2 : 1;
}
