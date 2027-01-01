/**
 * Raids from before the Horizon Cathedral, newest first, with what they still drop in Korea since Part 2 (December 23, 2026).
 * Smilegate's notes (https://lostark.game.onstove.com/News/Notice/Views/13623) removed gold, honing materials, cores,
 * auctions and first-clear rewards from them; the final gate kept its cards and a chance at its prestige reward.
 * Which cards and prestige rewards belong to which raid is from daloa.xyz/clear (January 1, 2027), the only source found
 * for it. Names are the western ones, matched by item ID on lostarkcodex.com. Pictures are in public/raids/old.
 * Every raid can also drop a card from a shared pool (almost all Legendary); the page just says "Legendary Card".
 */
export interface OldDrop {
  /** Picture(s) in public/raids/old; card art is "card-...". */
  icons: string[];
  name: string;
  /** Only the Hard difficulty drops it. */
  hard?: true;
}

export interface OldRaid {
  slug: string;
  name: string;
  kind: string;
  drops: OldDrop[];
}

const card = (name: string): OldDrop => ({ icons: [`card-${name.toLowerCase().replaceAll(" ", "-")}`], name: `${name} card` });
const hard = (icon: string, name: string): OldDrop => ({ icons: [icon], name, hard: true });

export const OLD_RAIDS: OldRaid[] = [
  {
    slug: "kazeros",
    name: "Kazeros",
    kind: "Kazeros Raid, Denouement",
    drops: [
      card("Abyss Lord Kazeros"),
      { icons: ["mount-abyss", "mount-death", "mount-corrupted"], name: "Mounts: Abyss, Death and Corrupted Wings", hard: true },
      hard("mvp-fortress", "MVP Background: Fortress of Destruction"),
    ],
  },
  { slug: "armoche", name: "Armoche", kind: "Kazeros Raid, Act 4", drops: [card("Primal Shadow Saydon")] },
  {
    slug: "mordum",
    name: "Mordum",
    kind: "Kazeros Raid, Act 3",
    drops: [card("Thaemine of Despair"), hard("mount-anguished", "Mount: Anguished Wings"), hard("mount-despair", "Mount: Despair Wings")],
  },
  {
    slug: "brelshaza-act2",
    name: "Brelshaza",
    kind: "Kazeros Raid, Act 2",
    drops: [card("Nightmare Brelshaza"), hard("mvp-apeiron", "MVP Background: Phantom Apeiron")],
  },
  { slug: "aegir", name: "Aegir", kind: "Kazeros Raid, Act 1", drops: [card("Rotten Akkan"), hard("trail", "Aegir's Abyssal Trail Effect")] },
  {
    slug: "behemoth",
    name: "Behemoth",
    kind: "Epic Raid",
    drops: [card("Behemoth of Storm"), { icons: ["trail"], name: "Behemoth's Tempest Trail Effect" }],
  },
  {
    slug: "echidna",
    name: "Echidna",
    kind: "Kazeros Raid, Overture",
    drops: [card("Echidna"), hard("mount-charm", "Mount: Wings of Charm"), hard("mount-sin", "Mount: Wings of Original Sin")],
  },
  {
    slug: "thaemine",
    name: "Thaemine",
    kind: "Legion Raid",
    drops: [card("Thaemine"), hard("mount-throne", "Mount: Throne of Despair"), hard("mount-fabiale", "Mount: Fabiale of Despair")],
  },
  {
    slug: "ivory-tower",
    name: "Ivory Tower",
    kind: "Abyssal Dungeon",
    drops: [{ icons: ["card-pack"], name: "Sage's Card Pack" }, hard("pet-kakung", "Pet: Twinkling Kakung")],
  },
  {
    slug: "akkan",
    name: "Akkan",
    kind: "Legion Raid",
    drops: [
      { icons: ["card-akkan", "card-brelshaza", "card-kakul-saydon", "card-vykas", "card-valtan"], name: "Legion Commander cards" },
      hard("pet-scamp-akkan", "Pet: Scamp Akkan"),
      hard("pet-hazy-akkan", "Pet: Hazy Akkan"),
    ],
  },
  {
    slug: "kayangel",
    name: "Kayangel",
    kind: "Abyssal Dungeon",
    drops: [
      { icons: ["card-pack"], name: "Rule Card Pack" },
      hard("mount-silent-wings", "Mount: Silent Wings"),
      hard("mount-forbidden-wings", "Mount: Forbidden Wings"),
    ],
  },
  { slug: "brelshaza", name: "Brelshaza", kind: "Legion Raid", drops: [card("Brelshaza")] },
  { slug: "kakul-saydon", name: "Kakul-Saydon", kind: "Legion Raid", drops: [card("Kakul-Saydon")] },
  { slug: "vykas", name: "Vykas", kind: "Legion Raid", drops: [card("Vykas")] },
  { slug: "valtan", name: "Valtan", kind: "Legion Raid", drops: [card("Valtan")] },
];
