/**
 * Raids the planner can track, from Mordum up, in release order (oldest first).
 * Item levels are the entry requirements per difficulty; check them after balance patches.
 */

export interface RaidMode {
  label: string;
  ilvl: number;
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
  /** Limited-time Extreme raids are never auto-picked, only chosen by hand. */
  extreme?: boolean;
}

export const PLANNER_RAIDS: PlannerRaid[] = [
  { id: "mordum", name: "Mordum", gates: 3, players: 8, release: 1, modes: [{ label: "Normal", ilvl: 1680 }, { label: "Hard", ilvl: 1700 }] },
  { id: "armoche", name: "Armoche", gates: 2, players: 8, release: 2, modes: [{ label: "Normal", ilvl: 1700 }, { label: "Hard", ilvl: 1720 }] },
  { id: "kazeros", name: "Kazeros", gates: 2, players: 8, release: 3, modes: [{ label: "Normal", ilvl: 1710 }, { label: "Hard", ilvl: 1730 }] },
  {
    id: "cathedral",
    name: "Horizon Cathedral",
    gates: 2,
    players: 4,
    release: 4,
    modes: [{ label: "Level 1", ilvl: 1700 }, { label: "Level 2", ilvl: 1720 }, { label: "Level 3", ilvl: 1750 }],
  },
  {
    id: "serca",
    name: "Serca",
    gates: 2,
    players: 4,
    release: 5,
    modes: [{ label: "Normal", ilvl: 1710 }, { label: "Hard", ilvl: 1730 }, { label: "Nightmare", ilvl: 1740 }],
  },
  {
    id: "belgardin",
    name: "Belgardin",
    gates: 2,
    players: 8,
    release: 6,
    modes: [{ label: "Normal", ilvl: 1750 }, { label: "Hard", ilvl: 1770 }, { label: "Nightmare", ilvl: 1780 }],
  },
  {
    id: "kazeros-extreme",
    name: "Kazeros Extreme",
    gates: 1,
    players: 8,
    release: 7,
    extreme: true,
    modes: [{ label: "Normal", ilvl: 1720 }, { label: "Hard", ilvl: 1750 }],
  },
  {
    id: "mordum-extreme",
    name: "Mordum Extreme",
    gates: 1,
    players: 8,
    release: 8,
    extreme: true,
    modes: [{ label: "Normal", ilvl: 1720 }, { label: "Hard", ilvl: 1750 }],
  },
];

export const raidById = (id: string) => PLANNER_RAIDS.find((r) => r.id === id);
