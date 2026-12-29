import { TRACER_GUIDES, TRACER_VIDEOS } from "./tracer.ts";

export type Archetype = "Warrior" | "Guardian Knight" | "Mage" | "Martial Artist" | "Assassin" | "Gunner" | "Specialist";
export type Role = "DPS" | "Support";

export interface GameClass {
  name: string;
  archetype: Archetype;
  roles: Role[];
  /** Path on lostark.nexus, e.g. "sorceress". */
  nexus: string;
  /** The class's two class engravings (Ark Passive paths). */
  engravings: [string, string];
  /** Guide outside Nexus, for a class Nexus doesn't have yet. */
  href?: string;
}

export const CLASSES: GameClass[] = [
  { name: "Berserker", archetype: "Warrior", nexus: "berserker", roles: ["DPS"], engravings: ["Mayhem", "Berserker's Technique"] },
  { name: "Destroyer", archetype: "Warrior", nexus: "destroyer", roles: ["DPS"], engravings: ["Rage Hammer", "Gravity Training"] },
  { name: "Gunlancer", archetype: "Warrior", nexus: "gunlancer", roles: ["DPS"], engravings: ["Lone Knight", "Combat Readiness"] },
  { name: "Paladin", archetype: "Warrior", nexus: "paladin", roles: ["Support", "DPS"], engravings: ["Blessed Aura", "Judgment"] },
  { name: "Valkyrie", archetype: "Warrior", nexus: "valkyrie", roles: ["Support", "DPS"], engravings: ["Shining Knight", "Liberator"] },
  { name: "Guardian Knight", archetype: "Guardian Knight", nexus: "guardianknight", roles: ["DPS"], engravings: ["Hellfire Successor", "Dreadful Roar"] },
  { name: "Slayer", archetype: "Warrior", nexus: "slayer", roles: ["DPS"], engravings: ["Predator", "Punisher"] },
  { name: "Arcanist", archetype: "Mage", nexus: "arcanist", roles: ["DPS"], engravings: ["Empress's Grace", "Order of the Emperor"] },
  { name: "Bard", archetype: "Mage", nexus: "bard", roles: ["Support", "DPS"], engravings: ["Desperate Salvation", "True Courage"] },
  { name: "Sorceress", archetype: "Mage", nexus: "sorceress", roles: ["DPS"], engravings: ["Igniter", "Reflux"] },
  { name: "Summoner", archetype: "Mage", nexus: "summoner", roles: ["DPS"], engravings: ["Master Summoner", "Communication Overflow"] },
  { name: "Striker", archetype: "Martial Artist", nexus: "striker", roles: ["DPS"], engravings: ["Deathblow", "Esoteric Flurry"] },
  { name: "Wardancer", archetype: "Martial Artist", nexus: "wardancer", roles: ["DPS"], engravings: ["First Intention", "Esoteric Skill Enhancement"] },
  { name: "Scrapper", archetype: "Martial Artist", nexus: "scrapper", roles: ["DPS"], engravings: ["Ultimate Skill: Taijutsu", "Shock Training"] },
  { name: "Soulfist", archetype: "Martial Artist", nexus: "soulfist", roles: ["DPS"], engravings: ["Supreme Art", "Robust Spirit"] },
  { name: "Glaivier", archetype: "Martial Artist", nexus: "glaivier", roles: ["DPS"], engravings: ["Pinnacle", "Control"] },
  { name: "Breaker", archetype: "Martial Artist", nexus: "breaker", roles: ["DPS"], engravings: ["Asura's Path", "Brawl King Storm"] },
  { name: "Deathblade", archetype: "Assassin", nexus: "deathblade", roles: ["DPS"], engravings: ["Remaining Energy", "Surge"] },
  { name: "Shadowhunter", archetype: "Assassin", nexus: "shadowhunter", roles: ["DPS"], engravings: ["Demonic Impulse", "Perfect Suppression"] },
  { name: "Reaper", archetype: "Assassin", nexus: "reaper", roles: ["DPS"], engravings: ["Hunger", "Lunar Voice"] },
  { name: "Souleater", archetype: "Assassin", nexus: "souleater", roles: ["DPS"], engravings: ["Full Moon Harvester", "Night's Edge"] },
  { name: "Sharpshooter", archetype: "Gunner", nexus: "sharpshooter", roles: ["DPS"], engravings: ["Loyal Companion", "Death Strike"] },
  { name: "Deadeye", archetype: "Gunner", nexus: "deadeye", roles: ["DPS"], engravings: ["Enhanced Weapon", "Pistoleer"] },
  { name: "Artillerist", archetype: "Gunner", nexus: "artillerist", roles: ["DPS"], engravings: ["Barrage Enhancement", "Firepower Enhancement"] },
  { name: "Machinist", archetype: "Gunner", nexus: "machinist", roles: ["DPS"], engravings: ["Evolutionary Legacy", "Arthetinean Skill"] },
  { name: "Gunslinger", archetype: "Gunner", nexus: "gunslinger", roles: ["DPS"], engravings: ["Peacemaker", "Time to Hunt"] },
  { name: "Tracer", archetype: "Gunner", nexus: "tracer", roles: ["DPS"], engravings: ["Celestial Bow", "Quasar Protocol"], href: TRACER_GUIDES[0].url },
  { name: "Artist", archetype: "Specialist", nexus: "artist", roles: ["Support", "DPS"], engravings: ["Recurrence", "Full Bloom"] },
  { name: "Wildsoul", archetype: "Specialist", nexus: "wildsoul", roles: ["DPS"], engravings: ["Ferality", "Phantom Beast Awakening"] },
  { name: "Dimensionalist", archetype: "Specialist", nexus: "dimensionalist", roles: ["DPS"], engravings: ["Time Wielder", "Space Wielder"] },
  { name: "Aeromancer", archetype: "Specialist", nexus: "aeromancer", roles: ["DPS"], engravings: ["Wind Fury", "Drizzle"] },
];

export const ARCHETYPES: Archetype[] = ["Warrior", "Guardian Knight", "Mage", "Martial Artist", "Assassin", "Gunner", "Specialist"];

export const NEXUS = "https://www.lostark.nexus";

export const buildUrl = (c: GameClass) => c.href ?? `${NEXUS}/${c.nexus}`;

/** The Class builds page, as the site owner can edit it. */
export interface BuildsPage {
  classes: { name: string; archetype: string; specs: string[]; url: string; support: boolean }[];
  /** Tracer's own panel. */
  guides: { title: string; blurb: string; url: string }[];
  videos: { id: string; title: string; by: string }[];
}
export type ClassEntry = BuildsPage["classes"][number];

/** Shown until the owner saves their own version. */
export const DEFAULT_BUILDS: BuildsPage = {
  classes: CLASSES.map((c) => ({ name: c.name, archetype: c.archetype, specs: [...c.engravings], url: buildUrl(c), support: c.roles.includes("Support") })),
  guides: TRACER_GUIDES,
  videos: TRACER_VIDEOS,
};

/** Handy Lost Ark Nexus tools for build planning. */
export const NEXUS_TOOLS = [
  { label: "Build Planner", path: "build" },
  { label: "Armory", path: "armory" },
  { label: "Ark Passives", path: "t4" },
  { label: "Synergies", path: "synergies" },
  { label: "Bracelets", path: "bracelets" },
  { label: "Combat Power", path: "combatpower" },
].map((t) => ({ ...t, href: `${NEXUS}/${t.path}` }));

/** Generic (base class) icons by archetype, also matched against unknown class names such as "Warrior Male". */
const ARCHETYPE_ICONS: [RegExp, string][] = [
  [/warrior/i, "warrior"],
  [/mage/i, "mage"],
  [/martial|fighter/i, "martial-artist"],
  [/assassin|delain/i, "assassin"],
  [/gunner/i, "gunner"],
  [/specialist/i, "specialist"],
];

/**
 * White class icon in public/classes/ (made from the game icons LOA Logs ships). A class name we don't know
 * gets its base class's icon when the name gives it away, otherwise the warrior one; no class, no icon.
 */
export function classIcon(name: string | undefined): string | null {
  const n = name?.trim();
  if (!n) return null;
  const c = CLASSES.find((x) => x.name.toLowerCase() === n.toLowerCase());
  if (c) return `/classes/${c.name.toLowerCase().replace(/\s+/g, "-")}.webp`;
  const generic = ARCHETYPE_ICONS.find(([re]) => re.test(n))?.[1] ?? "warrior";
  return `/classes/${generic}.webp`;
}
