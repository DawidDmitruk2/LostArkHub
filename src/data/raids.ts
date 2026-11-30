export type RaidTier = "Legion" | "Epic" | "Kazeros";

export interface Gate {
  name: string;
  mechanics: string[];
}

export interface Raid {
  id: string;
  name: string;
  tier: RaidTier;
  /** Minimum item level per difficulty. */
  ilvl: { normal: number; hard?: number };
  players: number;
  summary: string;
  gates: Gate[];
}

/**
 * Item levels follow the global (NA/EU) servers at time of writing.
 * Verify against current patch notes; edit freely.
 */
export const RAIDS: Raid[] = [
  {
    id: "valtan",
    name: "Valtan",
    tier: "Legion",
    ilvl: { normal: 1415, hard: 1445 },
    players: 8,
    summary: "The Demon Beast Commander. The classic first legion raid, built around stagger checks and counters.",
    gates: [
      {
        name: "Gate 1: Dark Mountain Predator & Destroyer Lucas",
        mechanics: [
          "Two bosses share a health pool. Keep them apart so their buffs don't stack.",
          "Stagger checks at the cage phases. Save your stagger skills for them.",
          "Watch the blue-glow counters and assign one counter player per side.",
        ],
      },
      {
        name: "Gate 2: Valtan",
        mechanics: [
          "Counter the charge attacks; a missed counter means a big wipe hit.",
          "Ghost phase near the end. Avoid the orbs and clean up the Ghost Valtan.",
          "Use the pillars to break the Minotaur rush.",
        ],
      },
    ],
  },
  {
    id: "vykas",
    name: "Vykas",
    tier: "Legion",
    ilvl: { normal: 1430, hard: 1460 },
    players: 8,
    summary: "The Covetous Legion Commander. Lots of positioning and debuff juggling, low on raw DPS checks.",
    gates: [
      {
        name: "Gate 1: Incubus Morphe",
        mechanics: ["Stagger checks between phases.", "Split into parties for the tentacle orb mechanic."],
      },
      {
        name: "Gate 2: Nightmare Gehenna",
        mechanics: ["Seed and orb management.", "Avoid stacking debuffs from the Covetous wings."],
      },
      {
        name: "Gate 3: Covetous Master Vykas",
        mechanics: [
          "Red/blue debuff swaps: stand with matching colors.",
          "Tetris-style floor patterns, so learn the safe tiles.",
          "Hard mode adds tighter DPS checks on the wing breaks.",
        ],
      },
    ],
  },
  {
    id: "kakul",
    name: "Kakul-Saydon",
    tier: "Legion",
    ilvl: { normal: 1475 },
    players: 4,
    summary: "The Phantom Legion Commander of chaos. A 4-player raid that leans on puzzle mechanics.",
    gates: [
      {
        name: "Gate 1: Saydon",
        mechanics: ["Dodge the clown pattern attacks.", "Shuffle mini-game: track the real Saydon."],
      },
      {
        name: "Gate 2: Kakul",
        mechanics: ["Coordinate the mirror bomb phase.", "Saw circles: rotate with the safe zone."],
      },
      {
        name: "Gate 3: Encore-Desiring Kakul-Saydon",
        mechanics: [
          "Bingo: call bomb placements so they don't kill teammates.",
          "Platformer phase: watch the timers and jump in order.",
          "Clown transformation: cleanse with your party mates.",
        ],
      },
    ],
  },
  {
    id: "brelshaza",
    name: "Brelshaza",
    tier: "Legion",
    ilvl: { normal: 1490, hard: 1540 },
    players: 8,
    summary: "The Phantom Legion Commander of illusion. Meteor positioning and floor tile management.",
    gates: [
      {
        name: "Gate 1: Gehenna Helkasirs",
        mechanics: ["Split groups for the prison mechanic.", "Keep tiles intact for later phases."],
      },
      {
        name: "Gate 2: Prokel",
        mechanics: ["Meteors break tiles, so drop them at the edges.", "Shield checks on the orb phase."],
      },
      {
        name: "Gates 3–4: Brelshaza",
        mechanics: [
          "Memory and pattern phases. Call out the shapes.",
          "Gate 4 starts with a wipe-tier DPS race.",
        ],
      },
    ],
  },
  {
    id: "akkan",
    name: "Akkan",
    tier: "Legion",
    ilvl: { normal: 1580, hard: 1600 },
    players: 8,
    summary: "The Plague Legion Commander. Contagion debuffs and tight party coordination.",
    gates: [
      { name: "Gate 1: Evergrace", mechanics: ["Corruption stack management.", "Split for the paired wipe attacks."] },
      { name: "Gate 2: Lord of Degradation", mechanics: ["Shared plague debuffs. Rotate who carries them."] },
      { name: "Gate 3: Akkan", mechanics: ["Mirror phase: position by debuff.", "Stagger and destruction checks."] },
    ],
  },
  {
    id: "thaemine",
    name: "Thaemine",
    tier: "Legion",
    ilvl: { normal: 1610, hard: 1630 },
    players: 8,
    summary: "The Darkness Legion Commander. Long gates, high DPS checks and a punishing hard-mode finale.",
    gates: [
      { name: "Gate 1: Killineza the Dark Worshipper", mechanics: ["Darkness stacks. Clear them on the light orbs."] },
      { name: "Gate 2: Valinak", mechanics: ["Orb captures and shared damage."] },
      { name: "Gate 3: Thaemine", mechanics: ["Red-blue chains and stagger checks."] },
      { name: "Gate 4 (Hard): Thaemine Reborn", mechanics: ["Hard mode only. Strict DPS and positioning."] },
    ],
  },
  {
    id: "echidna",
    name: "Echidna",
    tier: "Legion",
    ilvl: { normal: 1620, hard: 1640 },
    players: 8,
    summary: "A short two-gate raid and a good gold-per-hour option.",
    gates: [
      { name: "Gate 1", mechanics: ["Charm debuff checks.", "Snake rush dodges."] },
      { name: "Gate 2: Echidna", mechanics: ["Coordinated puzzle phase.", "Hard mode adds tight stagger windows."] },
    ],
  },
  {
    id: "behemoth",
    name: "Behemoth",
    tier: "Epic",
    ilvl: { normal: 1640 },
    players: 16,
    summary: "An epic raid for 16 players, split into two parties of eight.",
    gates: [
      { name: "Gate 1", mechanics: ["Split parties to handle separate mechanics.", "Watch the storm zones."] },
      { name: "Gate 2", mechanics: ["Coordinated stagger on the head.", "Both parties must clear their checks."] },
    ],
  },
  {
    id: "aegir",
    name: "Act 1: Aegir",
    tier: "Kazeros",
    ilvl: { normal: 1660, hard: 1680 },
    players: 8,
    summary: "The first Kazeros raid act. Uses the new Ark Passive gear tier.",
    gates: [
      { name: "Gate 1: Akkan, Lord of Death", mechanics: ["Updated Akkan patterns, plus a stagger race."] },
      { name: "Gate 2: Aegir", mechanics: ["Tidal mechanics and safe-zone rotations."] },
    ],
  },
  {
    id: "brelshaza-2",
    name: "Act 2: Brelshaza",
    tier: "Kazeros",
    ilvl: { normal: 1670, hard: 1690 },
    players: 8,
    summary: "Brelshaza returns. The illusion mechanics are reworked with heavier DPS checks.",
    gates: [
      { name: "Gate 1: Narok the Butcher", mechanics: ["Fast patterns with grab checks."] },
      { name: "Gate 2: Brelshaza", mechanics: ["Mirror tiles and meteors return in new forms."] },
    ],
  },
  {
    id: "mordum",
    name: "Act 3: Mordum",
    tier: "Kazeros",
    ilvl: { normal: 1680, hard: 1700 },
    players: 8,
    summary: "The third Kazeros act: a three-gate raid against the Flame of Darkness.",
    gates: [
      { name: "Gate 1", mechanics: ["Party splits and orb management."] },
      { name: "Gate 2", mechanics: ["Fire zones and coordinated staggers."] },
      { name: "Gate 3: Mordum", mechanics: ["Final DPS check with arena-wide wipes."] },
    ],
  },
];

export const raidGuideLinks = (raid: Raid) => [
  { label: "Video guides", href: `https://www.youtube.com/results?search_query=${encodeURIComponent(`lost ark ${raid.name} raid guide`)}` },
  { label: "Maxroll", href: "https://maxroll.gg/lost-ark" },
];
