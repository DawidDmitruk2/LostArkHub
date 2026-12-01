/**
 * System guides and tools linked from Lost Ark Nexus. Each uses a lostark.nexus short link
 * (lostark.nexus/<key>), which Nexus forwards to the guide it currently recommends.
 */

export interface GuideLink {
  key: string;
  title: string;
  blurb: string;
}

export interface GuideSection {
  title: string;
  links: GuideLink[];
}

export const NEXUS_ORIGIN = "https://lostark.nexus";
export const guideUrl = (key: string) => `${NEXUS_ORIGIN}/${key}`;

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    title: "New & returning",
    links: [
      { key: "quickstart", title: "Quick start", blurb: "Beginner and returner guide" },
      { key: "classadvice", title: "Class advice", blurb: "Overview of every class" },
      { key: "support", title: "Supporting", blurb: "How to play support well" },
      { key: "synergies", title: "Party synergies", blurb: "What each class brings to a party" },
    ],
  },
  {
    title: "Character systems",
    links: [
      { key: "t4", title: "Ark Passive", blurb: "Tier 4 Ark Passive system guide" },
      { key: "elixirs", title: "Elixirs", blurb: "Elixir system guide" },
      { key: "transcendence", title: "Transcendence", blurb: "Transcendence system guide" },
      { key: "karma", title: "Karma", blurb: "Karma system guide" },
      { key: "cardsets", title: "Card sets", blurb: "Best-in-slot endgame card sets" },
      { key: "gems", title: "Gems", blurb: "Gem priority cheat sheet" },
      { key: "engraving", title: "Engravings", blurb: "Engraving value sheet" },
      { key: "bracelet", title: "Bracelets", blurb: "Bracelet value sheet" },
    ],
  },
  {
    title: "Progression & calculators",
    links: [
      { key: "honing", title: "Honing", blurb: "Upgrade cost calculator" },
      { key: "honingforecast", title: "Honing forecast", blurb: "Estimate mats to a target item level" },
      { key: "arkgrid", title: "Ark Grid", blurb: "Astrogem calculator" },
      { key: "combatpower", title: "Combat power", blurb: "Combat power simulator" },
      { key: "attackpower", title: "Attack power", blurb: "Attack power coefficients" },
      { key: "weakness", title: "Weakness", blurb: "Weakness and damage coefficients" },
      { key: "defence", title: "Defence", blurb: "Defence coefficients" },
      { key: "stone", title: "Ability stones", blurb: "Stone cutting helper" },
      { key: "crafting", title: "Crafting", blurb: "Crafting profit calculator" },
      { key: "cardxp", title: "Card XP", blurb: "Card experience calculator" },
    ],
  },
  {
    title: "Content & rewards",
    links: [
      { key: "raidrewards", title: "Raid rewards", blurb: "Materials and gold per raid" },
      { key: "soloraids", title: "Solo raids", blurb: "Solo mode raid guides" },
      { key: "paradise", title: "Paradise", blurb: "Paradise data and odds" },
      { key: "paradiserewards", title: "Paradise rewards", blurb: "Paradise reward sheet" },
      { key: "hellrewards", title: "Hell rewards", blurb: "Hell reward picker" },
      { key: "cube", title: "Ebony cube", blurb: "Cube rewards per tier" },
      { key: "abyssals", title: "Abyssal dungeons", blurb: "Abyssal dungeon guides" },
      { key: "guardians", title: "Guardian raids", blurb: "Guardian raid guides" },
      { key: "rapport", title: "Rapport", blurb: "Rapport guide" },
      { key: "islands", title: "Islands", blurb: "Island guides" },
    ],
  },
  {
    title: "Raid cheat sheets",
    links: [
      { key: "mordum", title: "Mordum", blurb: "One-page cheat sheet" },
      { key: "armoche", title: "Armoche", blurb: "One-page cheat sheet" },
      { key: "kazeros", title: "Kazeros", blurb: "One-page cheat sheet" },
      { key: "serca", title: "Serca", blurb: "One-page cheat sheet" },
      { key: "horizoncathedral", title: "Horizon Cathedral", blurb: "One-page cheat sheet" },
    ],
  },
  {
    title: "Tools & databases",
    links: [
      { key: "codex", title: "Codex", blurb: "Item and skill database" },
      { key: "logs", title: "Logs", blurb: "Public clear logs and rankings" },
      { key: "armory", title: "Armory", blurb: "Character lookup" },
      { key: "newtestament", title: "LOA Logs", blurb: "DPS meter" },
      { key: "typing", title: "Typing practice", blurb: "Practice raid typing mechanics" },
    ],
  },
];

/** A link as shown and stored on the Guides page (the owner can edit the list; see /api/guides). */
export interface PageGuideLink {
  title: string;
  blurb: string;
  url: string;
}

export interface PageGuideSection {
  title: string;
  links: PageGuideLink[];
}

/** The built-in list, used until the owner saves their own. */
export const DEFAULT_GUIDES: PageGuideSection[] = GUIDE_SECTIONS.map((s) => ({
  title: s.title,
  links: s.links.map((l) => ({ title: l.title, blurb: l.blurb, url: guideUrl(l.key) })),
}));
