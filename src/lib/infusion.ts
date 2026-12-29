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

/** Halidom and Sigil slots: effects about 3 times as strong, dearer infusions and their own materials. */
export const COST = {
  artifact: { gold: 3000, cores: 10 },
  accessory: { gold: 1000, cores: 10 },
} as const;
export type SlotType = keyof typeof COST;

/**
 * Effect amounts at phase 1, lowest to highest grade, as [artifact, accessory]. From screenshots in Smilegate's guide and
 * the values on loadex.pages.dev, a few of which it works out from the other slot type (3 to 1). 0 = nobody has it yet.
 */
type Amounts = [artifact: number, accessory: number][];
const AMOUNTS: Amounts[] = [
  [[0.33, 0.11], [0.45, 0.15], [0.56, 0.18], [1.11, 0.37], [1.5, 0.5]],
  [[0.24, 0.08], [0.32, 0.11], [0.42, 0.14], [1.11, 0.37], [1.5, 0.5]],
  [[0, 0], [690, 230], [840, 280], [1730, 577], [0, 0]],
  [[2550, 850], [3390, 1130], [0, 0], [8490, 2830], [0, 0]],
  [[0, 0], [16, 5], [0, 0], [0, 0], [0, 0]],
  [[270, 90], [0, 0], [480, 160], [0, 0], [0, 0]],
  [[270, 90], [0, 0], [480, 160], [0, 0], [0, 0]],
];
/** Supports get their own, smaller Skill Power and Skill Damage. */
const SUPPORT_AMOUNTS: Amounts[] = [
  [[0.11, 0.04], [0.15, 0.05], [0.18, 0.06], [0.37, 0.12], [0.5, 0.17]],
  [[0.08, 0.03], [0.11, 0.04], [0.14, 0.05], [0.37, 0.12], [0.5, 0.17]],
];

/** "+1.72%", or null when nobody has the amount yet. Each phase adds 15% of phase 1. */
export function amountText(l: Line, type: SlotType, phase: number, support = false): string | null {
  const base = ((support && SUPPORT_AMOUNTS[l.kind]) || AMOUNTS[l.kind])[l.grade][type === "artifact" ? 0 : 1];
  if (!base) return null;
  const v = base * (1 + 0.15 * (phase - 1));
  return isSkill(l) ? `+${(Math.floor(v * 100 + 1e-6) / 100).toFixed(2)}%` : `+${Math.floor(v + 1e-6).toLocaleString("en-US")}`;
}

/** Base Attack Power a slot gives for its phase alone, in %. */
export const phaseBonus = (type: SlotType, phase: number) => Math.round((type === "artifact" ? 0.2333 : 0.0777) * (phase - 1) * 100) / 100;

/**
 * Combat Power a Highest line adds on an accessory at phase 1, in %, by kind. Skill Power and Skill Damage use LOA Dash's
 * averages (1.23 and 0.91 times their amount); Base Attack Power and the main stat are worked out from the before and after
 * numbers in Smilegate's guide. MP and defense count as nothing. Only good for telling which of two sets is better.
 */
const POWER = [0.615, 0.455, 0.1, 0.05, 0, 0, 0];
/** How strong each grade is next to Highest; the same for every kind. */
const GRADE_SHARE = [0.222, 0.296, 0.37, 0.74, 1];
export const powerOf = (lines: Line[] | null) => (lines ?? []).reduce((a, l) => a + POWER[l.kind] * GRADE_SHARE[l.grade], 0);

/** Whether saving `next` over `saved` raises (1), lowers (-1) or keeps (0) Combat Power. Phase and slot scale both sides alike. */
export const powerChange = (saved: Line[] | null, next: Line[]) => {
  const d = powerOf(next) - powerOf(saved);
  return Math.abs(d) < 1e-9 ? 0 : d > 0 ? 1 : -1;
};

/** A set to roll for: at least `lines` lines with one of these effects at `grade` or better. */
export interface Goal {
  kinds: readonly number[];
  grade: number;
  lines: number;
}

export const meetsGoal = (ls: Line[], g: Goal) => ls.filter((l) => g.kinds.includes(l.kind) && l.grade >= g.grade).length >= g.lines;

/** What a line still needs for a goal: bit 1 = the effect fits, bit 2 = the grade fits, so 3 = done. */
const fit = (l: Line, g: Goal) => (g.kinds.includes(l.kind) ? 1 : 0) + (l.grade >= g.grade ? 2 : 0);

/**
 * The best way to use transmutes for a goal: always the one with the best chance of still getting there, and none once the
 * goal is met or out of reach. `best` gives, for three lines and the transmutes left, the chance to succeed, how many
 * transmutes that takes on average, and what to transmute now.
 */
export function transmutePlan(g: Goal) {
  const sum = (xs: readonly { chance: number }[]) => xs.reduce((a, x) => a + x.chance, 0);
  const kind = sum(g.kinds.map((k) => KINDS[k]));
  const grade = sum(GRADES.slice(g.grade));
  type Step = { chance: number; used: number; move: { line: number; what: "kind" | "grade" } | null };
  const memo = new Map<string, Step>();
  const best = (fits: number[], left: number): Step => {
    if (fits.filter((f) => f === 3).length >= g.lines) return { chance: 1, used: 0, move: null };
    const key = `${fits.join("")}${left}`;
    const known = memo.get(key);
    if (known) return known;
    let top: Step = { chance: 0, used: 0, move: null };
    if (left > 0)
      fits.forEach((f, line) => {
        for (const what of ["kind", "grade"] as const) {
          const bit = what === "kind" ? 1 : 2;
          if (f & bit) continue;
          const p = what === "kind" ? kind : grade;
          const hit = best(fits.map((x, i) => (i === line ? x | bit : x)), left - 1);
          const miss = best(fits, left - 1);
          const chance = p * hit.chance + (1 - p) * miss.chance;
          if (chance > top.chance + 1e-12) top = { chance, used: 1 + p * hit.used + (1 - p) * miss.used, move: { line, what } };
        }
      });
    memo.set(key, top);
    return top;
  };
  return { best: (lines: Line[], left: number) => best(lines.map((l) => fit(l, g)), left), fits: best, kind, grade };
}

/** Average infusions and transmutes until a roll meets the goal, with up to `rerolls` transmutes per infusion. */
export function averageForGoal(g: Goal, rerolls = 0): { infusions: number; transmutes: number } {
  const plan = transmutePlan(g);
  const start = [0, 1, 2, 3].map((f) => (f & 1 ? plan.kind : 1 - plan.kind) * (f & 2 ? plan.grade : 1 - plan.grade));
  let chance = 0;
  let used = 0;
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 4; b++)
      for (let c = 0; c < 4; c++) {
        const p = start[a] * start[b] * start[c];
        const step = plan.fits([a, b, c], rerolls);
        chance += p * step.chance;
        used += p * step.used;
      }
  return { infusions: 1 / chance, transmutes: used / chance };
}

/** Infuse, transmuting up to `rerolls` times each, until the goal is met; at most `limit` infusions. */
export function rollForGoal(s: Slot, g: Goal, rerolls = 0, limit = 50_000, rng: Rng = Math.random): Slot {
  const plan = transmutePlan(g);
  for (let i = 0; i < limit; i++) {
    s = infuse(s, rng);
    for (let left = rerolls; left > 0; left--) {
      const { move } = plan.best(s.rolled!, left);
      if (!move) break;
      s = transmute(s, move.line, move.what, rng);
    }
    if (meetsGoal(s.rolled!, g)) break;
  }
  return s;
}
