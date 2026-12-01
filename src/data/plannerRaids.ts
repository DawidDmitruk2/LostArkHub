/**
 * Raids the planner can track, from Mordum up, in release order (oldest first).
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

export const PLANNER_RAIDS: PlannerRaid[] = [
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
    name: "Horizon Cathedral",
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

/** A raid's difficulties in display order: Solo/Matching first, then Normal upward. Keeps each mode's index. */
export const modesInOrder = (raid: PlannerRaid) =>
  raid.modes.map((mode, index) => ({ mode, index })).sort((a, b) => Number(!!b.mode.solo) - Number(!!a.mode.solo));

export const raidById = (id: string) => PLANNER_RAIDS.find((r) => r.id === id);

/** Gold for a set of gates of one difficulty, split into bound and tradable gold. */
export function modeGold(mode: RaidMode, gates?: number[]): { bound: number; unbound: number } {
  const list = gates ?? mode.gold.map((_, i) => i);
  const total = list.reduce((sum, g) => sum + (mode.gold[g] ?? 0), 0);
  const bound = Math.round(total * (mode.bound ?? 0));
  return { bound, unbound: total - bound };
}
