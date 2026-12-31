/**
 * Part 2 endgame raids. Item level, Combat Power and gold come from Smilegate's official Korean table (PART2_RAIDS_SOURCE,
 * December 23, 2026 update). Loot was checked for every raid, mode and
 * difficulty against two Korean sites, lobal.kr and daloa.xyz (December 28, 2026); core odds are from mokoko.co.kr and daloa.xyz. Smilegate may change them for the global version: check again when the global notes are out.
 */
export const PART2_RAIDS_SOURCE = "https://cdn-lostark.game.onstove.com/uploadfiles/97f8fbe1de1f40a4ad8fd25d347c96f4.html";

export type Part2Difficulty = "Normal" | "Hard" | "Master" | "Nightmare";

/** Guaranteed clear rewards per gate, the same in both modes. */
export interface Loot {
  destruction: [number, number];
  guardian: [number, number];
  medal: [number, number];
  /** Gear / accessories and Ark Grid cores per gate (the same in both gates). */
  gear: number;
  cores: number;
  /** Chance for each core to be Ancient, in percent. */
  ancientCore: number;
  /** Ancient Tuning Stones: Gate 2 of the hardest difficulties. "main" is weapon/artifact, "side" is armor/accessory. */
  tuning?: { main: number; side: number };
}

/** Destruction Stones per gate (Guardian Stones are always 3x that), Clear Medals per gate, then cores per gate and their Ancient chance. */
const loot = (d1: number, d2: number, medal: [number, number], cores: number, ancientCore: number, extra: Partial<Loot> = {}): Loot => ({
  destruction: [d1, d2],
  guardian: [d1 * 3, d2 * 3],
  medal,
  cores,
  ancientCore,
  gear: 2,
  ...extra,
});
const BELGARDIN_MEDALS: [number, number] = [1700, 2700];
const MEDALS: [number, number] = [1300, 2100];

export interface Part2Tier {
  name: Part2Difficulty;
  /** Normal is Companion (NPC party) only, Nightmare is Party only; the others have both. */
  modes: "companion" | "party" | "both";
  ilvl: number;
  combatPower: number;
  /** Total gold per gate, the same in both modes. */
  gold: [number, number];
  /** Part of the gold that is character-bound in Party mode. Companion mode always pays all of it bound. */
  partyBound: number;
  loot: Loot;
}

export interface Part2Raid {
  slug: "cathedral" | "serca" | "belgardin";
  name: string;
  kind: string;
  /** Gate 1 boss, shown in the picture (public/raids/<slug>.webp). */
  boss: string;
  drops: string;
  tiers: Part2Tier[];
}

export const PART2_RAIDS: Part2Raid[] = [
  {
    slug: "belgardin",
    name: "Belgardin",
    kind: "Shadow Raid",
    boss: "Belgardin, Arbiter of Death",
    drops: "Gear",
    tiers: [
      { name: "Normal", modes: "companion", ilvl: 1715, combatPower: 2000, gold: [16000, 24000], partyBound: 40000, loot: loot(20, 30, BELGARDIN_MEDALS, 4, 1) },
      { name: "Hard", modes: "both", ilvl: 1740, combatPower: 3400, gold: [20000, 30000], partyBound: 25000, loot: loot(35, 50, BELGARDIN_MEDALS, 4, 2) },
      { name: "Master", modes: "both", ilvl: 1765, combatPower: 5700, gold: [24800, 37200], partyBound: 15500, loot: loot(40, 60, BELGARDIN_MEDALS, 5, 2, { tuning: { main: 1, side: 3 } }) },
      { name: "Nightmare", modes: "party", ilvl: 1790, combatPower: 8800, gold: [30000, 45000], partyBound: 0, loot: loot(45, 70, BELGARDIN_MEDALS, 5, 2, { gear: 3, tuning: { main: 2, side: 6 } }) },
    ],
  },
  {
    slug: "serca",
    name: "Serca",
    kind: "Shadow Raid",
    boss: "Witch of Agony, Serca",
    drops: "Accessories",
    tiers: [
      { name: "Normal", modes: "companion", ilvl: 1700, combatPower: 1250, gold: [13500, 16500], partyBound: 30000, loot: loot(15, 25, MEDALS, 3, 0.07) },
      { name: "Hard", modes: "both", ilvl: 1715, combatPower: 2650, gold: [16500, 25500], partyBound: 31500, loot: loot(20, 30, MEDALS, 3, 1) },
      { name: "Master", modes: "both", ilvl: 1740, combatPower: 4400, gold: [20000, 30000], partyBound: 25000, loot: loot(35, 50, MEDALS, 4, 1) },
      { name: "Nightmare", modes: "party", ilvl: 1765, combatPower: 6900, gold: [25600, 38400], partyBound: 16000, loot: loot(40, 60, MEDALS, 5, 1, { gear: 3, tuning: { main: 2, side: 6 } }) },
    ],
  },
  {
    slug: "cathedral",
    name: "Horizon Cathedral",
    kind: "Abyssal Dungeon",
    boss: "Archbishop Arcenos",
    drops: "Gear or accessories",
    tiers: [
      { name: "Normal", modes: "companion", ilvl: 1700, combatPower: 1000, gold: [13500, 16500], partyBound: 30000, loot: loot(15, 25, MEDALS, 3, 0.07) },
      { name: "Hard", modes: "both", ilvl: 1715, combatPower: 2350, gold: [16000, 24000], partyBound: 40000, loot: loot(20, 30, MEDALS, 3, 1) },
      { name: "Master", modes: "both", ilvl: 1740, combatPower: 3900, gold: [20000, 30000], partyBound: 50000, loot: loot(35, 50, MEDALS, 4, 1) },
    ],
  },
];

export type Part2Mode = "companion" | "party";

/** The difficulties that exist in a mode. */
export const tiersFor = (raid: Part2Raid, mode: Part2Mode) => raid.tiers.filter((t) => t.modes === "both" || t.modes === mode);

/** Gate 2 chance drops. Sidereal Energy only drops in Party mode (mokoko.co.kr; Smilegate's December 30 notes call it a display error in Belgardin Solo Hard). The Cathedral has no boss card of its own. */
export function chanceDrops(raid: Part2Raid, mode: Part2Mode): { icon: string; name: string }[] {
  return [
    ...(mode === "party" ? [{ icon: "sidereal-energy", name: "Sidereal Energy" }] : []),
    { icon: "engraving-book", name: "Relic Engraving Recipe" },
    { icon: "card", name: raid.slug === "cathedral" ? "Cards" : `${raid.name} card` },
  ];
}

/** A guaranteed item: `amount` is the total over both gates, null if the difficulty doesn't give it. Icons are in public/items. */
export interface Drop {
  icon: string;
  name: string;
  amount: (t: Part2Tier) => number | null;
  note?: (t: Part2Tier) => string;
}

const sum = (g: [number, number]) => g[0] + g[1];

/** Columns of the official odds table. "Special" Ancient pieces have stronger basic effects. */
export const GRADES = ["Rare", "Epic", "Legendary", "Relic", "Ancient", "Ancient +3%", "Ancient +6%", "Ancient +10%"] as const;

/** Chance in percent per grade for one piece, in GRADES order. */
const GRADE_ODDS: Record<string, Partial<Record<Part2Tier["name"], number[]>>> = {
  cathedral: { Normal: [60, 40], Hard: [0, 60, 40], Master: [0, 40, 60] },
  serca: { Normal: [60, 40], Hard: [0, 60, 40], Master: [0, 0, 70, 30], Nightmare: [0, 0, 0, 70, 27, 2.4, 0.5, 0.1] },
  belgardin: { Normal: [60, 40], Hard: [0, 60, 40], Master: [0, 0, 60, 25, 15], Nightmare: [0, 0, 0, 70, 27, 2.4, 0.5, 0.1] },
};

/**
 * Grade chances per difficulty, only the grades that can drop. Official table for the paid extra rewards (updated
 * December 30, 2026). That day's patch notes give the same new odds for the gate drops:
 * https://lostark.game.onstove.com/News/Notice/Views/13645
 */
export const GRADE_ODDS_URL = "https://m-lostark.game.onstove.com/Probability/확률형 엔드 콘텐츠 더보기 보상";
export function gradeOdds(raid: Part2Raid, tiers: Part2Tier[]) {
  const odds = tiers.map((t) => GRADE_ODDS[raid.slug]?.[t.name] ?? []);
  return GRADES.map((grade, i) => ({ grade, chances: odds.map((o) => o[i] || null) })).filter((r) => r.chances.some(Boolean));
}

export function guaranteedDrops(raid: Part2Raid): Drop[] {
  const [main, side] = raid.slug === "serca" ? ["Artifact", "Accessory"] : ["Weapon", "Armor"];
  const id = (s: string) => `tuning-${s.toLowerCase()}`;
  const drops: Drop[] = [
    { icon: raid.slug === "serca" ? "t4-accessory" : "t4-gear", name: raid.drops, amount: (t) => t.loot.gear * 2 },
    { icon: "ark-core", name: "Ark Grid cores", amount: (t) => t.loot.cores * 2, note: (t) => `${t.loot.ancientCore}% Ancient` },
    { icon: "life-destruction", name: "Life Destruction Stone", amount: (t) => sum(t.loot.destruction) },
    { icon: "life-guardian", name: "Life Guardian Stone", amount: (t) => sum(t.loot.guardian) },
    { icon: "clear-medal", name: "Clear Medal", amount: (t) => sum(t.loot.medal) },
  ];
  if (raid.tiers.some((t) => t.loot.tuning))
    drops.push(
      { icon: id(main), name: `Ancient ${main} Tuning Stone`, amount: (t) => t.loot.tuning?.main ?? null },
      { icon: id(side), name: `Ancient ${side} Tuning Stone`, amount: (t) => t.loot.tuning?.side ?? null },
    );
  return drops;
}
