/**
 * What to do before Lost Ark Part 2 and before Smilegate takes over from Amazon.
 * Facts come from the official posts below. Items marked `tip` are our own advice based on them, not an official recommendation.
 *
 * In texts, {icon|label} shows an item icon (public/items/<icon>.webp) in front of the label.
 */
export const PART2_POST = "https://www.playlostark.com/en-us/news/articles/part-2-changes-gear-growth-systems";
export const TRANSFER_POST = "https://www.playlostark.com/en-us/news/articles/lost-ark-in-the-west";
export const KEY_DATES_POST = "https://www.playlostark.com/en-us/news/articles/transition-key-dates";
export const SERVICES_POST = "https://www.playlostark.com/en-us/news/articles/part-2-services-and-shop-changes";

/**
 * Start of the transition maintenance, which also brings Part 2: "Sunday, January 17 PT (Monday, January 18 KST and UTC)"
 * per the Dec 21, 2026 key dates post. The exact time isn't announced yet, so this is the start of Jan 18 UTC.
 */
export const TRANSITION_MAINTENANCE = Date.UTC(2027, 0, 18);

/** Part 2 goes live when that maintenance ends: "targeting" Wednesday, January 20. No time is announced, so this is the start of the day UTC. */
export const PART2_TARGET = Date.UTC(2027, 0, 20);

/** Whole days left until the maintenance (counting today's part as a day); 0 once it has begun. */
export function daysUntil(target: number, now: number): number {
  return Math.max(0, Math.ceil((target - now) / 86_400_000));
}
export const OPT_OUT_PAGE = "https://help.playlostark.com/hc/articles/53804334641307";
export const MAXROLL_PART2 = "https://maxroll.gg/lost-ark/news/list-of-major-overhauls-for-lost-ark-part-2-update";

/** Drawn icons for things that aren't items (see src/pages/Transfer.tsx). */
export type Glyph = "trophy" | "ticket" | "gear" | "tag" | "mail" | "note" | "chat" | "shield" | "calendar" | "link" | "check" | "cart";

export interface Task {
  /** Saved in the player's progress: never change or reuse one. */
  id: string;
  title: string;
  text: string;
  /** Item icons from public/items, or one drawn icon. */
  icons?: string[];
  glyph?: Glyph;
  tip?: boolean;
  link?: { label: string; url: string };
}

export interface TaskGroup {
  id: string;
  title: string;
  when: string;
  tasks: Task[];
}

export const TASK_GROUPS: TaskGroup[] = [
  {
    id: "part2",
    title: "Before Part 2",
    when: "Part 2 arrives with the transition maintenance, starting Sunday, January 17 PT (Monday, January 18 UTC).",
    tasks: [
      {
        id: "t3-mats",
        title: "Exchange Tier 3 honing materials for Tier 4",
        text: "Use the Honing Material Exchange NPC for your {t3-destruction|Destruction Stones}, {t3-guardian|Guardian Stones}, {t3-leapstone|Leapstones} and {t3-fusion|Fusion Materials}. Tier 3 honing materials are deleted in Part 2. Only {honor-shard|Honor Shards} turn into {silver|Silver}.",
        icons: ["t3-destruction", "t3-guardian", "t3-leapstone", "t3-fusion"],
      },
      {
        id: "t3-gems",
        title: "Combine Lv. 1 and 2 Tier 3 gems into Lv. 3 or higher",
        text: "{gem-annihilation-1|Annihilation} and {gem-crimson-1|Crimson Flame} gems at Lv. 1 and 2 are deleted. From Lv. 3 up they become Tier 4 Brilliant Gems two levels lower.",
        icons: ["gem-annihilation-3", "gem-crimson-3"],
      },
      {
        id: "bracelet",
        title: "Imbue an effect on your Tier 4 bracelets",
        text: "Only the best {bracelet|Bracelet} with an effect on each character becomes a Sigil Magick Infusion Scroll. One with no effect only gives dismantling materials.",
        icons: ["bracelet"],
      },
      {
        id: "brews",
        title: "Use up your recovery brews",
        text: "Drink every {aura-brew|Aura of Resonance Recovery Brew} and {rest-brew|Rest Bonus Recovery Brew}, and spend the Aura and Rest Bonus you have saved up. All of it is deleted with nothing in return.",
        icons: ["aura-brew", "rest-brew"],
      },
      {
        id: "sand",
        title: "Spend all your Sand of Trial",
        text: "Play Haal's Hourglass until you have no {sand-of-trial|Sand of Trial} left. It is deleted too.",
        icons: ["sand-of-trial"],
      },
      {
        id: "bloodstones",
        title: "Hand out your guild's Guild Bloodstones",
        text: "Guild Bloodstones still held by the guild are deleted, so ask your guild leader to share them out. Your own {bloodstone|Sylmael Bloodstones} turn into {silver|Silver}.",
        icons: ["bloodstone"],
      },
      {
        id: "achievements",
        title: "Finish achievements in content that is being removed",
        text: "Chaos Dungeon, Chaos Gate, {cube-ticket|Ebony Cube} and Primal Island are going away. Get any achievement you still want from them.",
        glyph: "trophy",
      },
      {
        id: "powerpass",
        title: "Apply Style Support from your Powerpass",
        text: "Style Support ends with Part 2. Powerpass sales already ended on December 16, 2026.",
        glyph: "ticket",
      },
      {
        id: "roster-chests",
        title: "Take roster-bound material chests to the right character",
        text: "Most roster-bound chests with Tier 4 honing materials turn into character-bound items. Move them to the character that should have the new materials, or use them up.",
        icons: ["destruction-crystal", "guardian-crystal"],
        tip: true,
      },
      {
        id: "stones",
        title: "Facet the Ability Stones you are saving",
        text: "Your best {ability-stone|Ability Stone} with 4 or more nodes on two valid engravings sets your new engraving slot levels. Unfaceted stones only become Powder of Transcendence.",
        icons: ["ability-stone"],
        tip: true,
      },
      {
        id: "keep-gear",
        title: "Keep your high-Quality gear and accessories",
        text: "You get extra upgrade tokens for the best Quality piece in each weapon and armor slot. Tier 4 Ancient accessories with Quality 67 or higher and valid effects become Magick Infusion Scrolls, so don't dismantle them.",
        glyph: "gear",
        tip: true,
      },
      {
        id: "listings",
        title: "Take down your Market and Auction House listings",
        text: "Every listing is cancelled by the update. Some items come back by mail as their replacement, others are deleted.",
        glyph: "tag",
        tip: true,
      },
    ],
  },
  {
    id: "transfer",
    title: "Before the Smilegate transfer",
    when: "Maintenance starts Sunday, January 17 PT (Monday, January 18 UTC), but the first two have earlier deadlines. The game should reopen Wednesday, January 20.",
    tasks: [
      {
        id: "opt-out",
        title: "Don't opt out if you want to keep your account",
        text: "The transfer is automatic. If you opted out, your characters, progress and items will not move to Smilegate. To undo an opt-out, send a reversal ticket to support by 11:59 pm PT on January 11, 2027.",
        glyph: "shield",
        link: { label: "Official opt-out page", url: OPT_OUT_PAGE },
      },
      {
        id: "store",
        title: "Do any shopping before the store closes on January 13",
        text: "The store, currency exchange and Mari's Secret Shop close on January 13 at 12:00 am PT. Mari's shop and many skins, pets and mounts won't come back in Part 2. Royal Crystals are only sold until the December 30 maintenance. Crystals you don't spend carry over.",
        glyph: "cart",
        link: { label: "Products leaving the shop", url: SERVICES_POST },
      },
      {
        id: "use-aura",
        title: "Use your Crystalline Aura items",
        text: "Free Crystalline Aura items you haven't used are deleted. Paid ones turn into Arkia's Blessing, but used after the transfer they only count for one roster. Used before it, the remaining days go to every roster.",
        glyph: "calendar",
      },
      {
        id: "mail",
        title: "Claim your mail and Product Inventory gifts",
        text: "Unclaimed in-game mail and free gifts in the Product Inventory (compensation, monthly and support gifts, login rewards) don't carry over. Claim them on every character before maintenance starts January 17 PT.",
        glyph: "mail",
      },
      {
        id: "memos",
        title: "Save your friend, blacklist and guild notes",
        text: "Friends list memos and group names, blacklist memos, and guild member nicknames and memos are not carried over. Take screenshots of the ones you need.",
        glyph: "note",
      },
      {
        id: "chat",
        title: "Screenshot chats and Stronghold messages",
        text: "Chat history, Stronghold gift messages and quiz data are lost. Chat macros do transfer.",
        glyph: "chat",
      },
    ],
  },
  {
    id: "after",
    title: "After the transfer",
    when: "On your first login with Smilegate.",
    tasks: [
      {
        id: "link-steam",
        title: "Launch the game from Steam as usual",
        text: "There's no separate sign-up and nothing to reinstall or buy again. Steam may download a client update first, and moving your data can take a few seconds to a few minutes on first login. You can also play on STOVE with the same Steam ID and progress.",
        glyph: "link",
      },
      {
        id: "terms",
        title: "Accept Smilegate's Terms of Service",
        text: "A popup asks on your first login. You have 12 months in game, then 12 more through support; data that's never accepted is deleted after 24 months.",
        glyph: "check",
      },
      {
        id: "rc-region",
        title: "Check which region your Royal Crystals went to",
        text: "Royal Crystals are now kept per region, and yours go to the region of your highest level character. Smilegate support can move them, but not ones bought after January 20.",
        glyph: "tag",
      },
    ],
  },
];

/**
 * What happens on its own, so there is nothing to do. Rates and binding are from the item lookup (ITEM_TRANSFER in codex.ts),
 * which lists Korea's conversions; the rest is from the official posts. `note` says how the replacement is bound.
 */
export const CONVERSIONS: { from: string; to: string; note?: string }[] = [
  {
    from: "{destruction-crystal|Crystallized Destruction Stones}, {guardian-crystal|Crystallized Guardian Stones} (Tier 4)",
    to: "{life-destruction|Life Destruction Stones}, {life-guardian|Life Guardian Stones}, 5 for 1",
    note: "Normal Destiny stones are 25 for 1. Binding stays the same.",
  },
  { from: "{superior-abidos|Superior Abidos Fusion Material}", to: "{lumenter-fusion|Lumenter Fusion Material}, 1 for 1", note: "Normal Abidos is 5 for 1. Binding stays the same." },
  { from: "{lavas-breath|Lava's Breath}, {glaciers-breath|Glacier's Breath}", to: "{great-ember|Great Ember}, {great-needle|Great Needle}, 1 for 1", note: "Binding stays the same." },
  {
    from: "{destiny-leapstone|Leapstones}, {metallurgy|Metallurgy}, {tailoring|Tailoring} (Tier 4)",
    to: "{growth-coin|Destiny Growth Coins} (exchange tokens)",
    note: "Binding stays the same, but character-bound ones give half as many coins.",
  },
  {
    from: "{destiny-shard|Destiny Shard Pouches}",
    to: "{growth-coin|Destiny Growth Coins}: 6 (S), 12 (M) or 18 (L)",
    note: "Roster-bound pouches stay roster-bound. Character-bound pouches give half.",
  },
  {
    from: "Roster-bound chests of Tier 4 honing materials and {cube-ticket|Ebony Cube tickets}",
    to: "The new materials or {growth-coin|Destiny Growth Coins}",
    note: "Become character-bound.",
  },
  { from: "{cube-ticket|Ebony Cube tickets}", to: "35 to 1,200 {growth-coin|Destiny Growth Coins} each", note: "Character-bound." },
  { from: "Karma and Quality upgrade materials", to: "{growth-coin|Destiny Growth Coins}" },
  { from: "{gem-doomfire|Doomfire}, {gem-blazing|Blazing} and Brilliant Gems (Tier 4)", to: "{brilliant-gem|New Brilliant Gems} of the same level", note: "Binding stays the same." },
  { from: "{stone-kit|Soaring Stone Engraving Setting Kits}", to: "Powder of Transcendence, sold for {silver|Silver}" },
  { from: "{tool-kit|Trade Skill Tool Restoration Kits}", to: "4 {life-crystal|Life Crystals} each", note: "Roster-bound." },
  { from: "Legendary and Relic Trade Skill Tools", to: "{gold|Gold}, for one of each eligible tool" },
  { from: "Regular Secret Maps", to: "{growth-coin|Destiny Growth Coins}: 400 for a Tier 3 Legendary map", note: "Character-bound." },
  { from: "Trade Skill Secret Maps", to: "{life-crystal|Life Crystals}" },
  { from: "Compasses and Charms", to: "New Cards, by the grade of the gear" },
  { from: "Active Crystalline Aura", to: "Arkia's Blessing for the same time, on every roster" },
  { from: "Active Azena's Blessing", to: "Keeps its remaining time, with new Part 2 effects" },
  { from: "Active Inanna's Blessing", to: "71 Royal Crystals per day left" },
  { from: "Unused Inanna's Blessing items", to: "2,000 Royal Crystals each" },
  { from: "{gold|Gold}, {silver|Silver}, Royal Crystals and Blue Crystals", to: "Move to Smilegate in full" },
];

/** Deleted with nothing in return. */
export const REMOVED = ["Tier 3 and older accessories", "Tier 3 bracelets", "Skill Runes"];
