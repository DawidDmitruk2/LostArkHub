/**
 * Raids the planner can track, from Mordum up, in release order (oldest first).
 * Item levels are the entry requirements per difficulty; check them after balance patches.
 *
 * Gold per gate comes from the community Tylobic sheet (via lostmokokos.com, Sept 2026) where it lists a
 * difficulty. Values marked "est." were not listed there and are estimates: verify them on the in-game reward screen.
 */

export interface RaidMode {
  label: string;
  ilvl: number;
  /** Gold for clearing each gate (bound + unbound), in gate order. */
  gold: number[];
  /** Share of that gold that is character-bound (0 = all tradable, 1 = all bound). */
  bound?: number;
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
  { id: "mordum", name: "Mordum", gates: 3, players: 8, release: 1, modes: [{ label: "Normal", ilvl: 1680, gold: [4000, 7000, 10000], bound: 0.5 /* est. */ }, { label: "Hard", ilvl: 1700, gold: [5000, 8000, 14000], bound: 0.5 }] },
  { id: "armoche", name: "Armoche", gates: 2, players: 8, release: 2, modes: [{ label: "Normal", ilvl: 1700, gold: [10000, 17000] /* est. */ }, { label: "Hard", ilvl: 1720, gold: [13500, 24500] }] },
  { id: "kazeros", name: "Kazeros", gates: 2, players: 8, release: 3, modes: [{ label: "Normal", ilvl: 1710, gold: [13000, 25000] /* est. */ }, { label: "Hard", ilvl: 1730, gold: [16000, 32000] }] },
  {
    id: "cathedral",
    name: "Horizon Cathedral",
    gates: 2,
    players: 4,
    release: 4,
    modes: [
      { label: "Level 1", ilvl: 1700, gold: [12000, 18000], bound: 1 /* est. */ },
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
      { label: "Normal", ilvl: 1710, gold: [14000, 21000] /* est. */ },
      { label: "Hard", ilvl: 1730, gold: [17500, 26500] /* est. */ },
      { label: "Nightmare", ilvl: 1740, gold: [21000, 33000] },
    ],
  },
  {
    id: "belgardin",
    name: "Belgardin",
    gates: 2,
    players: 8,
    release: 6,
    modes: [
      { label: "Normal", ilvl: 1750, gold: [25000, 37000], bound: 0.5 },
      { label: "Hard", ilvl: 1770, gold: [28000, 42000], bound: 0.5 /* est. */ },
      { label: "Nightmare", ilvl: 1780, gold: [32000, 48000], bound: 0.5 /* est. */ },
    ],
  },
  {
    id: "kazeros-extreme",
    name: "Kazeros Extreme",
    gates: 1,
    players: 8,
    release: 7,
    extreme: true,
    modes: [{ label: "Normal", ilvl: 1720, gold: [20000] }, { label: "Hard", ilvl: 1750, gold: [50000] }],
  },
  {
    id: "mordum-extreme",
    name: "Mordum Extreme",
    gates: 1,
    players: 8,
    release: 8,
    extreme: true,
    modes: [{ label: "Normal", ilvl: 1720, gold: [20000] }, { label: "Hard", ilvl: 1750, gold: [50000] }],
  },
];

export const raidById = (id: string) => PLANNER_RAIDS.find((r) => r.id === id);

/** Gold for a set of gates of one difficulty, split into bound and tradable gold. */
export function modeGold(mode: RaidMode, gates?: number[]): { bound: number; unbound: number } {
  const list = gates ?? mode.gold.map((_, i) => i);
  const total = list.reduce((sum, g) => sum + (mode.gold[g] ?? 0), 0);
  const bound = Math.round(total * (mode.bound ?? 0));
  return { bound, unbound: total - bound };
}
