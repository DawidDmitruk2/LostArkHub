export type Archetype = "Warrior" | "Guardian Knight" | "Mage" | "Martial Artist" | "Assassin" | "Gunner" | "Specialist";
export type Role = "DPS" | "Support";

export interface GameClass {
  name: string;
  archetype: Archetype;
  roles: Role[];
  /** Path on lostark.nexus, e.g. "sorceress". */
  nexus: string;
  /** The class's two class engravings (Ark Passive paths). */
  engravings?: [string, string];
}

export const CLASSES: GameClass[] = [
  { name: "Berserker", archetype: "Warrior", nexus: "berserker", roles: ["DPS"], engravings: ["Mayhem", "Berserker's Technique"] },
  { name: "Destroyer", archetype: "Warrior", nexus: "destroyer", roles: ["DPS"], engravings: ["Rage Hammer", "Gravity Training"] },
  { name: "Gunlancer", archetype: "Warrior", nexus: "gunlancer", roles: ["DPS"], engravings: ["Lone Knight", "Combat Readiness"] },
  { name: "Paladin", archetype: "Warrior", nexus: "paladin", roles: ["Support", "DPS"], engravings: ["Blessed Aura", "Judgment"] },
  { name: "Valkyrie", archetype: "Warrior", nexus: "valkyrie", roles: ["Support", "DPS"] },
  { name: "Guardian Knight", archetype: "Guardian Knight", nexus: "guardianknight", roles: ["DPS"] },
  { name: "Slayer", archetype: "Warrior", nexus: "slayer", roles: ["DPS"], engravings: ["Predator", "Punisher"] },
  { name: "Arcanist", archetype: "Mage", nexus: "arcanist", roles: ["DPS"], engravings: ["Empress's Grace", "Order of the Emperor"] },
  { name: "Bard", archetype: "Mage", nexus: "bard", roles: ["Support", "DPS"], engravings: ["Desperate Salvation", "True Courage"] },
  { name: "Sorceress", archetype: "Mage", nexus: "sorceress", roles: ["DPS"], engravings: ["Igniter", "Reflux"] },
  { name: "Summoner", archetype: "Mage", nexus: "summoner", roles: ["DPS"], engravings: ["Master Summoner", "Communication Overflow"] },
  { name: "Striker", archetype: "Martial Artist", nexus: "striker", roles: ["DPS"], engravings: ["Deathblow", "Esoteric Flurry"] },
  { name: "Wardancer", archetype: "Martial Artist", nexus: "wardancer", roles: ["DPS"], engravings: ["First Intention", "Esoteric Skill Enhancement"] },
  { name: "Scrapper", archetype: "Martial Artist", nexus: "scrapper", roles: ["DPS"], engravings: ["Ultimate Skill: Taijutsu", "Shock Training"] },
  { name: "Soulfist", archetype: "Martial Artist", nexus: "soulfist", roles: ["DPS"], engravings: ["Energy Overflow", "Robust Spirit"] },
  { name: "Glaivier", archetype: "Martial Artist", nexus: "glaivier", roles: ["DPS"], engravings: ["Pinnacle", "Control"] },
  { name: "Breaker", archetype: "Martial Artist", nexus: "breaker", roles: ["DPS"], engravings: ["Asura's Path", "Brawl King Storm"] },
  { name: "Deathblade", archetype: "Assassin", nexus: "deathblade", roles: ["DPS"], engravings: ["Remaining Energy", "Surge"] },
  { name: "Shadowhunter", archetype: "Assassin", nexus: "shadowhunter", roles: ["DPS"], engravings: ["Demonic Impulse", "Perfect Suppression"] },
  { name: "Reaper", archetype: "Assassin", nexus: "reaper", roles: ["DPS"], engravings: ["Hunger", "Lunar Voice"] },
  { name: "Souleater", archetype: "Assassin", nexus: "souleater", roles: ["DPS"] },
  { name: "Sharpshooter", archetype: "Gunner", nexus: "sharpshooter", roles: ["DPS"], engravings: ["Loyal Companion", "Death Strike"] },
  { name: "Deadeye", archetype: "Gunner", nexus: "deadeye", roles: ["DPS"], engravings: ["Enhanced Weapon", "Pistoleer"] },
  { name: "Artillerist", archetype: "Gunner", nexus: "artillerist", roles: ["DPS"], engravings: ["Barrage Enhancement", "Firepower Enhancement"] },
  { name: "Machinist", archetype: "Gunner", nexus: "machinist", roles: ["DPS"], engravings: ["Evolutionary Legacy", "Arthetinean Skill"] },
  { name: "Gunslinger", archetype: "Gunner", nexus: "gunslinger", roles: ["DPS"], engravings: ["Peacemaker", "Time to Hunt"] },
  { name: "Artist", archetype: "Specialist", nexus: "artist", roles: ["Support", "DPS"], engravings: ["Recurrence", "Full Bloom"] },
  { name: "Wildsoul", archetype: "Specialist", nexus: "wildsoul", roles: ["DPS"] },
  { name: "Dimensionalist", archetype: "Specialist", nexus: "dimensionalist", roles: ["DPS"] },
  { name: "Aeromancer", archetype: "Specialist", nexus: "aeromancer", roles: ["DPS"], engravings: ["Wind Fury", "Drizzle"] },
];

export const ARCHETYPES: Archetype[] = ["Warrior", "Guardian Knight", "Mage", "Martial Artist", "Assassin", "Gunner", "Specialist"];

export const NEXUS = "https://www.lostark.nexus";

export const nexusUrl = (c: GameClass) => `${NEXUS}/${c.nexus}`;

/** Handy Lost Ark Nexus tools for build planning. */
export const NEXUS_TOOLS = [
  { label: "Build Planner", path: "build" },
  { label: "Armory", path: "armory" },
  { label: "Ark Passives", path: "t4" },
  { label: "Synergies", path: "synergies" },
  { label: "Bracelets", path: "bracelets" },
  { label: "Combat Power", path: "combatpower" },
].map((t) => ({ ...t, href: `${NEXUS}/${t.path}` }));

/** Class icon (64px game icon from LOA Logs, in public/classes/), or null for an unknown class name. */
export function classIcon(name: string | undefined): string | null {
  const c = name && CLASSES.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
  return c ? `/classes/${c.name.toLowerCase().replace(/\s+/g, "-")}.png` : null;
}
