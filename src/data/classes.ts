export type Archetype = "Warrior" | "Mage" | "Martial Artist" | "Assassin" | "Gunner" | "Specialist";
export type Role = "DPS" | "Support";

export interface GameClass {
  name: string;
  archetype: Archetype;
  roles: Role[];
  /** The class's two class engravings (Ark Passive paths). */
  engravings?: [string, string];
}

export const CLASSES: GameClass[] = [
  { name: "Berserker", archetype: "Warrior", roles: ["DPS"], engravings: ["Mayhem", "Berserker's Technique"] },
  { name: "Destroyer", archetype: "Warrior", roles: ["DPS"], engravings: ["Rage Hammer", "Gravity Training"] },
  { name: "Gunlancer", archetype: "Warrior", roles: ["DPS"], engravings: ["Lone Knight", "Combat Readiness"] },
  { name: "Paladin", archetype: "Warrior", roles: ["Support", "DPS"], engravings: ["Blessed Aura", "Judgment"] },
  { name: "Slayer", archetype: "Warrior", roles: ["DPS"], engravings: ["Predator", "Punisher"] },
  { name: "Arcanist", archetype: "Mage", roles: ["DPS"], engravings: ["Empress's Grace", "Order of the Emperor"] },
  { name: "Bard", archetype: "Mage", roles: ["Support", "DPS"], engravings: ["Desperate Salvation", "True Courage"] },
  { name: "Sorceress", archetype: "Mage", roles: ["DPS"], engravings: ["Igniter", "Reflux"] },
  { name: "Summoner", archetype: "Mage", roles: ["DPS"], engravings: ["Master Summoner", "Communication Overflow"] },
  { name: "Striker", archetype: "Martial Artist", roles: ["DPS"], engravings: ["Deathblow", "Esoteric Flurry"] },
  { name: "Wardancer", archetype: "Martial Artist", roles: ["DPS"], engravings: ["First Intention", "Esoteric Skill Enhancement"] },
  { name: "Scrapper", archetype: "Martial Artist", roles: ["DPS"], engravings: ["Ultimate Skill: Taijutsu", "Shock Training"] },
  { name: "Soulfist", archetype: "Martial Artist", roles: ["DPS"], engravings: ["Energy Overflow", "Robust Spirit"] },
  { name: "Glaivier", archetype: "Martial Artist", roles: ["DPS"], engravings: ["Pinnacle", "Control"] },
  { name: "Breaker", archetype: "Martial Artist", roles: ["DPS"], engravings: ["Asura's Path", "Brawl King Storm"] },
  { name: "Deathblade", archetype: "Assassin", roles: ["DPS"], engravings: ["Remaining Energy", "Surge"] },
  { name: "Shadowhunter", archetype: "Assassin", roles: ["DPS"], engravings: ["Demonic Impulse", "Perfect Suppression"] },
  { name: "Reaper", archetype: "Assassin", roles: ["DPS"], engravings: ["Hunger", "Lunar Voice"] },
  { name: "Souleater", archetype: "Assassin", roles: ["DPS"] },
  { name: "Sharpshooter", archetype: "Gunner", roles: ["DPS"], engravings: ["Loyal Companion", "Death Strike"] },
  { name: "Deadeye", archetype: "Gunner", roles: ["DPS"], engravings: ["Enhanced Weapon", "Pistoleer"] },
  { name: "Artillerist", archetype: "Gunner", roles: ["DPS"], engravings: ["Barrage Enhancement", "Firepower Enhancement"] },
  { name: "Machinist", archetype: "Gunner", roles: ["DPS"], engravings: ["Evolutionary Legacy", "Arthetinean Skill"] },
  { name: "Gunslinger", archetype: "Gunner", roles: ["DPS"], engravings: ["Peacemaker", "Time to Hunt"] },
  { name: "Artist", archetype: "Specialist", roles: ["Support", "DPS"], engravings: ["Recurrence", "Full Bloom"] },
  { name: "Aeromancer", archetype: "Specialist", roles: ["DPS"], engravings: ["Wind Fury", "Drizzle"] },
];

export const ARCHETYPES: Archetype[] = ["Warrior", "Mage", "Martial Artist", "Assassin", "Gunner", "Specialist"];

const q = (s: string) => encodeURIComponent(s);

export const buildLinks = (c: GameClass) => [
  { label: "Maxroll", href: "https://maxroll.gg/lost-ark/build-guides" },
  { label: "Videos", href: `https://www.youtube.com/results?search_query=${q(`lost ark ${c.name} build guide`)}` },
  { label: "Reddit", href: `https://www.reddit.com/r/lostarkgame/search/?q=${q(`${c.name} build`)}` },
];
