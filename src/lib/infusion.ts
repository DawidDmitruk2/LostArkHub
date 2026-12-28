/**
 * Magick Infusion (마력 주입) rules and odds, from Smilegate's official Korean probability page, December 23, 2026:
 * https://m-lostark.game.onstove.com/Probability/마력 주입
 */

export const KINDS = [
  { dps: "Skill Power", support: "Skill Power Support", chance: 0.045 },
  { dps: "Skill Damage", support: "Skill Damage Support", chance: 0.07 },
  { dps: "Base Attack Power", support: "Base Attack Power", chance: 0.105 },
  { dps: "Strength / Dexterity / Intelligence", support: "Strength / Dexterity / Intelligence", chance: 0.18 },
  { dps: "Max MP", support: "Max MP", chance: 0.2 },
  { dps: "Physical Defense", support: "Physical Defense", chance: 0.2 },
  { dps: "Magick Defense", support: "Magick Defense", chance: 0.2 },
] as const;

/** Lowest to highest. */
export const GRADES = [
  { name: "Lowest", chance: 0.32 },
  { name: "Low", chance: 0.28 },
  { name: "Mid", chance: 0.24 },
  { name: "High", chance: 0.105 },
  { name: "Highest", chance: 0.055 },
] as const;

export const MAX_PHASE = 11;
export const TRANSMUTES = 3;

/** Phase XP and instant phase-up chance: from phase i + 1 to i + 2. */
const step = (need: number, xp: number, chance: number, transmuteXp: number, transmuteChance: number) => ({ need, xp, chance, transmuteXp, transmuteChance });
export const PHASES = [
  ...[10000, 11000, 12000, 13000].map((n) => step(n, 180, 0.027, 45, 0.0065)),
  ...[14000, 15000, 16000].map((n) => step(n, 140, 0.018, 35, 0.0045)),
  ...[17000, 18000, 19000].map((n) => step(n, 100, 0.01, 25, 0.0025)),
];

export interface Line {
  /** Index in KINDS / GRADES. */
  kind: number;
  grade: number;
}

export interface Slot {
  phase: number;
  xp: number;
  saved: Line[] | null;
  /** The last roll, until it's saved or replaced. */
  rolled: Line[] | null;
  transmutesLeft: number;
  infusions: number;
  transmutes: number;
}

export type Rng = () => number;

export const newSlot = (): Slot => ({ phase: 1, xp: 0, saved: null, rolled: null, transmutesLeft: 0, infusions: 0, transmutes: 0 });

export function pick(table: readonly { chance: number }[], rng: Rng): number {
  let r = rng() * table.reduce((a, t) => a + t.chance, 0);
  for (let i = 0; i < table.length; i++) if ((r -= table[i].chance) < 0) return i;
  return table.length - 1;
}

/** Add XP; a phase-up (lucky or from a full bar) resets the XP to 0. */
function grow(s: Slot, by: "infuse" | "transmute", rng: Rng): Pick<Slot, "phase" | "xp"> {
  if (s.phase >= MAX_PHASE) return { phase: s.phase, xp: 0 };
  const p = PHASES[s.phase - 1];
  const xp = s.xp + (by === "infuse" ? p.xp : p.transmuteXp);
  const lucky = rng() < (by === "infuse" ? p.chance : p.transmuteChance);
  return lucky || xp >= p.need ? { phase: s.phase + 1, xp: 0 } : { phase: s.phase, xp };
}

export function infuse(s: Slot, rng: Rng = Math.random): Slot {
  const rolled = [0, 1, 2].map(() => ({ kind: pick(KINDS, rng), grade: pick(GRADES, rng) }));
  return { ...s, ...grow(s, "infuse", rng), rolled, transmutesLeft: TRANSMUTES, infusions: s.infusions + 1 };
}

/** Reroll only the type or only the grade of one unsaved line. */
export function transmute(s: Slot, line: number, what: "kind" | "grade", rng: Rng = Math.random): Slot {
  if (!s.rolled || s.transmutesLeft < 1) return s;
  const rolled = s.rolled.map((l, i) => (i === line ? { ...l, [what]: pick(what === "kind" ? KINDS : GRADES, rng) } : l));
  return { ...s, ...grow(s, "transmute", rng), rolled, transmutesLeft: s.transmutesLeft - 1, transmutes: s.transmutes + 1 };
}

/** Saving replaces all three lines and gives up the remaining transmutes. */
export const save = (s: Slot): Slot => (s.rolled ? { ...s, saved: s.rolled, rolled: null, transmutesLeft: 0 } : s);

/** Skill Power or Skill Damage. */
export const isSkill = (l: Line) => l.kind <= 1;

/** Infuse until `done`, at most `limit` times. */
export function infuseUntil(s: Slot, done: (s: Slot) => boolean, limit = 50_000, rng: Rng = Math.random): Slot {
  for (let i = 0; i < limit; i++) {
    s = infuse(s, rng);
    if (done(s)) break;
  }
  return s;
}

/** Average number of infusions (no transmutes) to go from one phase to the next, with an empty XP bar. */
export function averageInfusions(phase: number): number {
  const p = PHASES[phase - 1];
  return p ? (1 - (1 - p.chance) ** Math.ceil(p.need / p.xp)) / p.chance : 0;
}
