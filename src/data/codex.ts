/**
 * Part 2 items: where they come from and what they do. From mokoko.co.kr's material, exchange and system pages and the
 * Korean December 23, 2026 update. English names are the ones already used in the western version (matched by item ID on
 * lostarkcodex.com); `translated` marks our own translation of items that are new in Part 2.
 */
export const CODEX_CATEGORIES = ["Honing", "Refining", "Magick Infusion", "Ark Grid", "Gems & engravings", "Gear", "Life skills & Stronghold", "Battle items", "Companions", "Paradise", "Currency"] as const;
export type CodexCategory = (typeof CODEX_CATEGORIES)[number];

export interface CodexItem {
  /** public/items/<icon>.webp */
  icon: string;
  name: string;
  /** Korean name, so the item can also be found by it. */
  kr: string;
  category: CodexCategory;
  use: string;
  sources: string[];
  translated?: true;
  /** Opens when the item is clicked. */
  href?: string;
}

/** What each Part 1 item turns into. */
export const ITEM_TRANSFER = "https://lostark-part2-notes.vercel.app/items.html";

const REQUESTS = "Adventurer's Requests";
const COMPASS = "Golden Compass (character reward)";
const COMPASS_ROSTER = "Golden Compass (roster reward)";
const ALDEBARAN = "Aldebaran merchants' special deal";
const WORKSHOP = "Stronghold workshop, from Life Crystals";
const COINS = "Destiny Growth Coin shop";
const RAIDS = "All three raids";
const DISMANTLE = "Dismantling Tier 4 Ancient gear";
const EXPLORE = "Companion Expedition exploration";
const MEDALS = "Growth Support shop, for Clear Medals";
const SNOW = "Snow festival token shop";
const HELL = "Paradise: Hell chests";
const AZENA = "Azena's Blessing daily chest";
const FRONTIER = "Guardian Frontier first clears";

const tuning = (part: string, kr: string, slots: string, raid: string): CodexItem => ({
  icon: `tuning-${part.toLowerCase()}`,
  name: `Ancient ${part} Tuning Stone`,
  kr: `고대 ${kr} 조율석`,
  category: "Refining",
  use: `Rerolls a Refine effect on Tier 4 Ancient gear: ${slots}.`,
  sources: [REQUESTS, DISMANTLE, raid, ...(part === "Artifact" || part === "Accessory" ? [EXPLORE] : [FRONTIER]), "Peyto Members shop"],
});

export const CODEX: CodexItem[] = [
  { icon: "life-destruction", name: "Life Destruction Stone", kr: "생명의 파괴석", category: "Honing", use: "Honing the weapon and Vambraces slots.", sources: [REQUESTS, RAIDS, ALDEBARAN, COINS, EXPLORE, MEDALS, HELL, SNOW] },
  { icon: "life-guardian", name: "Life Guardian Stone", kr: "생명의 수호석", category: "Honing", use: "Honing the six armor slots.", sources: [REQUESTS, RAIDS, ALDEBARAN, COINS, EXPLORE, MEDALS, HELL, SNOW] },
  { icon: "lumenter-fusion", name: "Lumenter Fusion Material", kr: "루멘테르 융화 재료", category: "Honing", use: "Needed for every honing attempt.", sources: [WORKSHOP, COMPASS_ROSTER, ALDEBARAN, COINS, EXPLORE, MEDALS, HELL, SNOW] },
  { icon: "great-ember", name: "Great Ember", kr: "위대한 불씨", category: "Honing", use: "Optional: raises the honing chance of the weapon and Vambraces slots.", sources: [ALDEBARAN, AZENA] },
  { icon: "great-needle", name: "Great Needle", kr: "위대한 바늘", category: "Honing", use: "Optional: raises the honing chance of the armor slots.", sources: [ALDEBARAN, AZENA] },

  tuning("Weapon", "무기", "weapon and Vambraces", "Belgardin (Master, Nightmare)"),
  tuning("Armor", "방어구", "the six armor pieces", "Belgardin (Master, Nightmare)"),
  tuning("Artifact", "보구", "Halidom and Sigil", "Serca (Nightmare)"),
  tuning("Accessory", "장신구", "necklace, earrings, rings and bracelet", "Serca (Nightmare)"),
  { icon: "sidereal-energy", name: "Sidereal Energy", kr: "에스더의 기운", category: "Refining", use: "Growing and refining Sidereal Weapons.", sources: ["Raids in Party mode (rare)", MEDALS, "Market"] },

  { icon: "core-artifact", name: "Artifact Magic Core", kr: "보구 마력핵", category: "Magick Infusion", use: "Infusing the Halidom and Sigil slots.", sources: [REQUESTS, COMPASS, WORKSHOP, ALDEBARAN, COINS, EXPLORE, HELL, SNOW] },
  { icon: "core-accessory", name: "Accessory Magic Core", kr: "장신구 마력핵", category: "Magick Infusion", use: "Infusing the necklace, earring, ring and bracelet slots.", sources: [REQUESTS, COMPASS, WORKSHOP, ALDEBARAN, COINS, EXPLORE, HELL, SNOW] },
  { icon: "controller-artifact", name: "Artifact Magic Controller", kr: "보구 마력 제어기", category: "Magick Infusion", use: "Transmutes one infused line on the Halidom and Sigil slots.", sources: [ALDEBARAN, "Lost Ark shop, 100 Crystals", SNOW] },
  { icon: "controller-accessory", name: "Accessory Magic Controller", kr: "장신구 마력 제어기", category: "Magick Infusion", use: "Transmutes one infused line on the accessory slots.", sources: [ALDEBARAN, "Lost Ark shop, 35 Crystals", SNOW] },

  { icon: "ark-core", name: "Ark Grid core", kr: "아크 그리드 코어", category: "Ark Grid", use: "Six slots (Order and Chaos: Sun, Moon, Star). Astrogems in it switch on its effects.", sources: ["All three raids, best Ancient chance in Belgardin from Hard", "Core boxes from Core Essence"] },
  { icon: "core-essence", name: "Core Essence", kr: "코어 정수", category: "Ark Grid", use: "Crafting core boxes of the type you pick: 95% Relic, 5% Ancient.", sources: ["Registering cores in the Ark Grid", SNOW] },
  { icon: "astrogem", name: "Astrogem", kr: "아크 그리드 젬", category: "Ark Grid", use: "Four go into each core. Process them first; fuse three to get a new one.", sources: [REQUESTS, COMPASS, ALDEBARAN, HELL, SNOW] },
  { icon: "astrogem-fragment", name: "Astrogem Shard", kr: "젬 파편", category: "Ark Grid", use: "Crafting random Order or Chaos Astrogem boxes. Shared by the roster.", sources: ["Dismantling Astrogems"] },

  { icon: "brilliant-gem", name: "Gems (level 1-12)", kr: "광휘의 보석 · 성휘의 보석", category: "Gems & engravings", use: "More damage or less cooldown on a skill. Fuse three for the next level (two for level 12).", sources: [COMPASS_ROSTER, "Guardian Frontier", "Market", "Growth Support shop: level 6 for medals, 7-8 for gold"] },
  { icon: "engraving-book", name: "Relic Engraving Recipe", kr: "유물 각인서", category: "Gems & engravings", use: "Every 5 raise that engraving one step for the whole roster.", sources: [COMPASS_ROSTER, "Raids, Gate 2 (chance)", "Netherworld (Paradise)", SNOW, "Market"] },
  { icon: "engraving-manual", name: "Engraving Manual", kr: "각인 비법서", category: "Gems & engravings", use: "Upgrading a character's engraving slots with silver. One slot takes 1,740 in total.", sources: [REQUESTS, COMPASS_ROSTER, HELL, FRONTIER], translated: true },

  { icon: "t4-gear", name: "Tier 4 gear", kr: "티어 4 장비", category: "Gear", use: "Wear it, or feed it to the same piece (same tier, slot and grade) to refine it: +5 item level each, up to 5 times.", sources: ["Belgardin", "Horizon Cathedral", COMPASS, REQUESTS] },
  { icon: "t4-accessory", name: "Tier 4 accessories", kr: "티어 4 장신구", category: "Gear", use: "Same as gear. Infused lines stay on the slot when you swap the accessory.", sources: ["Serca", "Horizon Cathedral", COMPASS, REQUESTS] },
  { icon: "t5-accessory", name: "Tier 5 accessories (upcoming)", kr: "티어 5 장신구", category: "Gear", use: "The next accessory tier. Tier 4 tuning stones won't work on them, so don't stock up too much.", sources: ["Charnier, a new Shadow Raid: February 2027 in the West (January 20 in Korea)"] },

  { icon: "growth-elixir", name: "Growth Elixir", kr: "성장의 비약", category: "Companions", use: "Levelling Companions.", sources: ["Companion Expedition", SNOW, "New and returning player attendance"], translated: true },
  { icon: "awakening-elixir", name: "Awakening Elixir", kr: "각성의 비약", category: "Companions", use: "Getting a Companion past its level caps. Some only work on one Companion.", sources: ["Companion Expedition subjugations", SNOW, "New and returning player attendance"], translated: true },

  { icon: "bound-gold", name: "Character-bound gold", kr: "캐릭터 귀속 골드", category: "Currency", use: "Spent like gold by that character only, and used up first. Some things don't accept it.", sources: ["Raids (all of it in Solo)", REQUESTS, COMPASS, HELL] },
  { icon: "clear-medal", name: "Clear Medal", kr: "클리어 메달", category: "Currency", use: "The Growth Support shop, in the Integrated Shop (Alt + =).", sources: [RAIDS] },
  { icon: "growth-coin", name: "Destiny Growth Coin", kr: "운명의 성장 주화", category: "Currency", href: ITEM_TRANSFER, use: "Trading for honing materials and Magic Cores in the Integrated Shop. Get honing materials first, cores cost a lot of coins.", sources: ["Your old Part 1 materials"] },
  { icon: "adventure-seal", name: "Adventurer's Seal", kr: "모험의 인장", category: "Currency", use: "The Stronghold seal shop (ship materials, card packs, sailors, Pet Enhancement Tokens) and normal pet training.", sources: ["Stronghold dispatches"] },

  { icon: "life-crystal", name: "Life Crystal", kr: "생명의 결정", category: "Life skills & Stronghold", use: "Crafting fusion material, Magic Cores, battle items and food in the Stronghold, or selling in bundles of 100. Crystals from your farm are roster-bound.", sources: ["Any life skill (can be sold)", "Stronghold farm, daily (bound)", "Market"] },
  { icon: "life-energy-potion", name: "Life Energy Potion", kr: "생명의 기운 회복 물약", category: "Life skills & Stronghold", use: "Refills Life Energy, which every life skill uses up.", sources: ["Lost Ark shop, 10 for 230 Crystals", ALDEBARAN] },
  { icon: "world-tree-leaf", name: "World Tree Leaf", kr: "세계수의 잎", category: "Life skills & Stronghold", use: "Collectible. Trade them for rewards with Chapman in the city taverns.", sources: ["Random find while doing any life skill"] },
  { icon: "pet-token", name: "Pet Enhancement Token", kr: "펫 성장의 증표", category: "Life skills & Stronghold", use: "Raising a pet's grade: Rare to Epic to Legendary.", sources: ["Stronghold seal shop", "Releasing pets you don't use"] },
  { icon: "pet-ticket", name: "Pet Functions Voucher", kr: "펫 기능 이용권", category: "Life skills & Stronghold", use: "Storage, mail, market and repairs through your pet, for a limited time.", sources: [ALDEBARAN] },
  { icon: "rapport-chest", name: "Rapport Selection Chest", kr: "호감도 선택 상자", category: "Life skills & Stronghold", use: "Pick a gift to raise an NPC's rapport.", sources: [ALDEBARAN] },
  { icon: "dark-grenade", name: "Dark Grenade", kr: "암흑 수류탄", category: "Battle items", use: "The target takes more damage. Throwing another one extends it, up to 60 seconds.", sources: [WORKSHOP] },
  { icon: "corrosive-bomb", name: "Corrosive Bomb", kr: "부식 폭탄", category: "Battle items", use: "Lowers the target's defense. Throwing another one extends it, up to 60 seconds.", sources: [WORKSHOP] },
  { icon: "whirlwind-grenade", name: "Whirlwind Grenade", kr: "회오리 수류탄", category: "Battle items", use: "Extra stagger damage for stagger checks.", sources: [WORKSHOP] },
  { icon: "destruction-bomb", name: "Destruction Bomb", kr: "파괴 폭탄", category: "Battle items", use: "Breaks boss parts when your skills aren't enough.", sources: [WORKSHOP] },
  { icon: "sacred-bomb", name: "Splendid Sacred Bomb", kr: "빛나는 성스러운 폭탄", category: "Battle items", use: "Clears harmful effects from party members around it.", sources: [WORKSHOP] },
  { icon: "sacred-charm", name: "Sacred Charm", kr: "성스러운 부적", category: "Battle items", use: "Frees you from stuns and other harmful effects.", sources: [WORKSHOP] },
  { icon: "atropine-potion", name: "Atropine Potion", kr: "아드로핀 물약", category: "Battle items", use: "A short damage boost, for burst phases and timed damage checks.", sources: [WORKSHOP] },
  { icon: "time-stop-potion", name: "Time Stop Potion", kr: "시간 정지 물약", category: "Battle items", use: "Makes you untouchable for a moment, to survive a failed mechanic.", sources: [WORKSHOP] },
  { icon: "armament-stone", name: "Armament Honing Stone", kr: "무구 강화석", category: "Companions", use: "Honing the six armaments that strengthen all Companions in Companion Expedition.", sources: ["Companion Expedition", SNOW], translated: true },
  { icon: "paradise-ticket", name: "Crucible Challenge Ticket", kr: "증명 도전권", category: "Paradise", use: "One entry to the Crucible, the boss fights that unlock higher stages.", sources: ["Paradise: Elysian, 5 runs a week", "Paradise content shop, 100,000 silver"] },
  { icon: "hell-key", name: "Hell Key", kr: "지옥 열쇠", category: "Paradise", use: "One run in Hell. Rewards depend on your reward power when you use it, so use it after upgrading, but before the season ends.", sources: ["Paradise: Crucible", "Weekly Crucible ranking, if you fought at your ranked stage or higher last week", "Paradise shop"] },
  { icon: "abyss-key", name: "Netherworld Key", kr: "나락 열쇠", category: "Paradise", use: "A riskier Hell with better rewards: the wrong floor kills you and you get one revive.", sources: ["Gambling Hell Keys at the altar in Hell"] },
  { icon: "restoration-stone", name: "Restoration Stone", kr: "복원석", category: "Paradise", use: "Upgrading your Paradise relic slots, or trading for Essence of Paradise.", sources: ["Dismantling Paradise relics"] },
  { icon: "resonance-stone", name: "Resonance Stone", kr: "공명석", category: "Paradise", use: "Raising the rank of Paradise relics restored to stage 9 or higher.", sources: ["Dismantling Legendary or better Paradise relics"] },
  { icon: "paradise-essence", name: "Essence of Paradise", kr: "낙원의 정수", category: "Paradise", use: "Buying extra Elysian and Crucible entries in the Paradise shop.", sources: ["Trading in Restoration Stones"] },
  { icon: "silver", name: "Silver", kr: "실링", category: "Currency", use: "Upgrading engraving slots, Guardian Frontier from stage 4, guild donations.", sources: [COMPASS_ROSTER, "Dismantling gear below Ancient", FRONTIER] },
  { icon: "ocean-coin", name: "High Seas Coin", kr: "대양의 주화", category: "Currency", use: "The shops that used to take Pirate Coins.", sources: ["Sailing co-op quests"] },
  { icon: "platinum-coin", name: "Ancient Platinum Coin", kr: "고대의 백금화", category: "Currency", use: "Special currency; check the Integrated Shop (Alt + =) for what takes it.", sources: [SNOW, COINS, ALDEBARAN] },
  { icon: "card", name: "Cards", kr: "카드", category: "Gems & engravings", use: "Card sets. Duplicates and card XP awaken them for stronger set effects.", sources: [REQUESTS, COMPASS_ROSTER, "Raids, Gate 2 (chance)", "Stronghold seal shop", MEDALS, SNOW] },
  { icon: "romantic-kit", name: "Romantic Ingredient Kit", kr: "로맨틱 재료 키트", category: "Refining", use: "Growing Sidereal Weapons, together with Sidereal Energy.", sources: [WORKSHOP] },
  { icon: "gold", name: "Gold", kr: "골드", category: "Currency", use: "Honing, refining, infusing and the market.", sources: ["Serca and Belgardin in Party mode", "Selling on the market", "Selling Royal Crystals"] },
];

/** Every icon the owner can give a codex item (public/items). */
export const ITEM_ICONS = [
  "ability-stone", "abyss-key", "adventure-seal", "ark-core", "armament-stone", "astrogem",
  "astrogem-fragment", "atropine-potion", "aura-brew", "awakening-elixir", "bloodstone", "bound-gold",
  "bracelet", "brilliant-gem", "card", "clear-medal", "controller-accessory", "controller-artifact",
  "core-accessory", "core-artifact", "core-essence", "corrosive-bomb", "cube-ticket", "dark-grenade",
  "destiny-leapstone", "destiny-shard", "destruction-bomb", "destruction-crystal", "engraving-book", "engraving-manual",
  "gem-annihilation-1", "gem-annihilation-3", "gem-blazing", "gem-crimson-1", "gem-crimson-3", "gem-doomfire",
  "glaciers-breath", "gold", "great-ember", "great-needle", "growth-coin", "growth-elixir",
  "guardian-crystal", "hell-key", "honor-shard", "lavas-breath", "life-crystal", "life-destruction",
  "life-energy-potion", "life-guardian", "lumenter-fusion", "metallurgy", "ocean-coin", "paradise-essence",
  "paradise-ticket", "pet-ticket", "pet-token", "platinum-coin", "rapport-chest", "resonance-stone",
  "rest-brew", "restoration-stone", "romantic-kit", "sacred-bomb", "sacred-charm", "sand-of-trial",
  "sidereal-energy", "silver", "stone-kit", "superior-abidos", "t3-destruction", "t3-fusion",
  "t3-guardian", "t3-leapstone", "t4-accessory", "t4-gear", "t5-accessory", "tailoring",
  "time-stop-potion", "tool-kit", "tuning-accessory", "tuning-armor", "tuning-artifact", "tuning-weapon",
  "whirlwind-grenade", "world-tree-leaf",
];
