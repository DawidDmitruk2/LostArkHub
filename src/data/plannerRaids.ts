import { PART2_RAIDS, type Part2Difficulty } from "./part2Raids.ts";
import { TRANSITION_MAINTENANCE } from "./transferChecklist.ts";

/**
 * Raids the planner can track. Part 1 numbers apply until the transition maintenance starts, then the Part 2 ones at
 * the bottom take over by themselves (see `part2Live`).
 *
 * Part 1: raids from Mordum up, in release order (oldest first).
 * Item levels are the entry requirements per difficulty; check them after balance patches.
 *
 * Gold per gate and the bound share come from lostmokokos.com (community Tylobic sheet, Sept 2026 patch).
 * Belgardin isn't listed there: totals are from the "Lost Ark Raids/Dungeons Boss Data" sheet, and its Matching
 * mode pays like Normal with 50% bound gold (official Arbiter of Death release notes).
 * Extreme Normal gold is from the same sheet; Extreme Hard from the Act 3 Extreme announcement.
 *
 * Bound gold: Normal and Solo/Matching tiers of the T4 raids pay half their gold roster-bound; Horizon Cathedral
 * pays only character-bound gold; Hard and Nightmare (except Mordum Hard) are fully tradable.
 */

export interface RaidMode {
  label: string;
  ilvl: number;
  /** Gold for clearing each gate (bound + unbound), in gate order. */
  gold: number[];
  /** Share of that gold that is bound (0 = all tradable, 0.5 = half, 1 = all bound). */
  bound?: number;
  /**
   * Solo / Matching mode: same item level and rewards as Normal. Kept at the end of `modes` so stored
   * difficulty indexes don't shift, and never picked automatically.
   */
  solo?: true;
  /** No longer offered; only keeps the place of a stored difficulty index. */
  retired?: true;
}

export interface PlannerRaid {
  id: string;
  name: string;
  gates: number;
  /** Party size: 4-player raids (Serca, Horizon Cathedral) or 8-player. */
  players: 4 | 8;
  /** Release order, oldest = 1. Used to pick the newest raids a character can enter. */
  release: number;
  modes: RaidMode[];
  /** Limited-time Extreme raids are never auto-picked, only chosen by hand. They pay gold on top of the 3 gold raids. */
  extreme?: boolean;
}

export const PART1_PLANNER_RAIDS: PlannerRaid[] = [
  {
    id: "mordum",
    name: "Mordum",
    gates: 3,
    players: 8,
    release: 1,
    modes: [
      { label: "Normal", ilvl: 1680, gold: [4000, 7000, 10000], bound: 0.5 },
      { label: "Hard", ilvl: 1700, gold: [5000, 8000, 14000], bound: 0.5 },
      { label: "Solo", ilvl: 1680, gold: [4000, 7000, 10000], bound: 0.5, solo: true },
    ],
  },
  {
    id: "armoche",
    name: "Armoche",
    gates: 2,
    players: 8,
    release: 2,
    modes: [
      { label: "Normal", ilvl: 1700, gold: [10000, 17000], bound: 0.5 },
      { label: "Hard", ilvl: 1720, gold: [13500, 24500] },
      { label: "Solo", ilvl: 1700, gold: [10000, 17000], bound: 0.5, solo: true },
    ],
  },
  {
    id: "kazeros",
    name: "Kazeros",
    gates: 2,
    players: 8,
    release: 3,
    modes: [
      { label: "Normal", ilvl: 1710, gold: [13000, 19000], bound: 0.5 },
      { label: "Hard", ilvl: 1730, gold: [16000, 32000] },
      { label: "Solo", ilvl: 1710, gold: [13000, 19000], bound: 0.5, solo: true },
    ],
  },
  {
    id: "cathedral",
    name: "Cathedral",
    gates: 2,
    players: 4,
    release: 4,
    modes: [
      { label: "Level 1", ilvl: 1700, gold: [13500, 16500], bound: 1 },
      { label: "Level 2", ilvl: 1720, gold: [16000, 24000], bound: 1 },
      { label: "Level 3", ilvl: 1750, gold: [20000, 30000], bound: 1 },
    ],
  },
  {
    id: "serca",
    name: "Serca",
    gates: 2,
    players: 4,
    release: 5,
    modes: [
      { label: "Normal", ilvl: 1710, gold: [13000, 19000], bound: 0.5 },
      { label: "Hard", ilvl: 1730, gold: [17500, 26500] },
      { label: "Nightmare", ilvl: 1740, gold: [21000, 33000] },
      { label: "Matching", ilvl: 1710, gold: [13000, 19000], bound: 0.5, solo: true },
    ],
  },
  {
    id: "belgardin",
    name: "Belgardin",
    gates: 2,
    players: 8,
    release: 6,
    modes: [
      { label: "Normal", ilvl: 1750, gold: [20000, 30000] },
      { label: "Hard", ilvl: 1770, gold: [25000, 37000] },
      { label: "Nightmare", ilvl: 1780, gold: [30000, 45000] },
      { label: "Matching", ilvl: 1750, gold: [20000, 30000], bound: 0.5, solo: true },
    ],
  },
  {
    id: "kazeros-extreme",
    name: "Kazeros Extreme",
    gates: 1,
    players: 8,
    release: 7,
    extreme: true,
    modes: [{ label: "Normal", ilvl: 1730, gold: [20000] }, { label: "Hard", ilvl: 1750, gold: [50000] }],
  },
  {
    id: "mordum-extreme",
    name: "Mordum Extreme",
    gates: 1,
    players: 8,
    release: 8,
    extreme: true,
    modes: [{ label: "Normal", ilvl: 1730, gold: [20000] }, { label: "Hard", ilvl: 1750, gold: [50000] }],
  },
];

/**
 * Part 2 difficulties in stored order. Indexes keep the meaning they had in Part 1 (Serca 2 is Nightmare in both), so
 * Master comes last where Nightmare already existed, and Matching (3) became Normal, which is with Companions.
 */
const PART2_ORDER: Record<string, Part2Difficulty[]> = {
  cathedral: ["Normal", "Hard", "Master"],
  serca: ["Normal", "Hard", "Nightmare", "Normal", "Master"],
  belgardin: ["Normal", "Hard", "Nightmare", "Normal", "Master"],
};

/** Part 2 raids, with the item levels and Party gold of `PART2_RAIDS`. With Companions all of the gold is bound. */
export const PART2_PLANNER_RAIDS: PlannerRaid[] = PART1_PLANNER_RAIDS.flatMap((old) => {
  const raid = PART2_RAIDS.find((r) => r.slug === old.id);
  if (!raid) return [];
  const modes = PART2_ORDER[raid.slug].map((name, i, all): RaidMode => {
    const t = raid.tiers.find((tier) => tier.name === name)!;
    return { label: name, ilvl: t.ilvl, gold: t.gold, bound: t.partyBound / (t.gold[0] + t.gold[1]), ...(all.indexOf(name) < i ? { retired: true } : {}) };
  });
  return [{ ...old, modes }];
});

/** Only on the dev server: adding ?part2 to a page's address shows it as it will be in Part 2. */
export const part2Preview = (): boolean => !!import.meta.env?.DEV && typeof location !== "undefined" && new URLSearchParams(location.search).has("part2");

/** Whether the Part 2 numbers apply: from the start of the transition maintenance (January 17 PT). */
export const part2Live = (): boolean => Date.now() >= TRANSITION_MAINTENANCE || part2Preview();

/** The raids that can be picked now. */
export const plannerRaids = (): PlannerRaid[] => (part2Live() ? PART2_PLANNER_RAIDS : PART1_PLANNER_RAIDS);

/** How many (non-Extreme) raids a character can earn gold from each week. */
export const goldRaidLimit = () => (part2Live() ? 2 : 3);

/** A raid's difficulties in display order: Solo/Matching first, then by item level. Keeps each mode's index. */
export const modesInOrder = (raid: PlannerRaid) =>
  raid.modes
    .map((mode, index) => ({ mode, index }))
    .filter(({ mode }) => !mode.retired)
    .sort((a, b) => Number(!!b.mode.solo) - Number(!!a.mode.solo) || a.mode.ilvl - b.mode.ilvl);

export const part1RaidById = (id: string) => PART1_PLANNER_RAIDS.find((r) => r.id === id);

/** A raid by id. Raids that Part 2 drops are still found, so old raid groups keep their name. */
export const raidById = (id: string) => plannerRaids().find((r) => r.id === id) ?? part1RaidById(id);

/** Gold for a set of gates of one difficulty, split into bound and tradable gold. */
export function modeGold(mode: RaidMode, gates?: number[]): { bound: number; unbound: number } {
  const list = gates ?? mode.gold.map((_, i) => i);
  const total = list.reduce((sum, g) => sum + (mode.gold[g] ?? 0), 0);
  const bound = Math.round(total * (mode.bound ?? 0));
  return { bound, unbound: total - bound };
}
