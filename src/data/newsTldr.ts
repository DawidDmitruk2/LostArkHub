/**
 * Hand-written TL;DRs for official news posts, keyed by article URL.
 * Shown as a TL;DR button on the latest official post (see FeaturedWithTldr in pages/News.tsx).
 */
export interface NewsTldr {
  sections: { heading: string; points: string[] }[];
}

export const NEWS_TLDR: Record<string, NewsTldr> = {
  "https://www.playlostark.com/en-us/news/articles/part-2-changes-gear-growth-systems": {
    sections: [
      {
        heading: "The big picture",
        points: [
          "Part 2 is a full overhaul of gear, growth and most systems. No release date yet; details may still change.",
          "Your existing gear, materials and items get converted. Most leftover materials become Part 2 Upgrade Material Exchange Tokens.",
          "Powerpass sales end December 16th, 2026.",
        ],
      },
      {
        heading: "Do this before the Part 2 maintenance",
        points: [
          "Exchange Tier 3 honing materials for Tier 4 at the Honing Material Exchange NPC (T3 mats are deleted).",
          "Imbue an effect on any un-imbued Tier 4 Bracelet.",
          "Combine T3 Annihilation/Crimson Flame gems Lv. 1–2 up to Lv. 3+ (Lv. 1–2 are deleted).",
          "Use up Aura of Resonance / Rest Bonus brews and Sand of Trial (Haal's Hourglass).",
          "Hand out Guild Bloodstones to guildmates; they are deleted.",
          "Finish any achievements for Chaos Dungeon, Chaos Gate, Ebony Cube and Primal Island.",
          "Apply Powerpass Style Support.",
        ],
      },
      {
        heading: "Gear and honing",
        points: [
          "16 slots: Weapon, Vambraces, 6 armor (Belt is new), Halidom + Sigil artifacts, 6 accessories. New gear can't be sold or traded.",
          "Honing is per slot now. Advanced and Special Honing are gone, and so is Quality (refunded as tokens).",
          "Old gear converts by item level, rounded up to the next 5 (e.g. 1726–1730 → 1730). Honing levels and Artisan's Energy carry over; Belt starts from 0.",
          "Sidereal Weapons are reworked to grow by Refining; Evolution levels convert and excess materials are refunded.",
        ],
      },
      {
        heading: "Accessories, bracelets, engravings, gems",
        points: [
          "Accessories get item levels and slot-based growth; Refine and bracelet imbuing are removed. New ones are granted from your gear's item level.",
          "Good T4 Ancient/Relic accessories (Quality 67+, valid stats) become Magick Infusion Scrolls (grade 1–6). The rest become Luminous Gem Shards (→ Silver). T3 accessories are just deleted.",
          "Only your best T4 Bracelet becomes a Sigil scroll (grade 1–21); other bracelets are dismantled.",
          "Ability Stones and Faceting are removed. Engravings start at Relic, and your best faceted stone (4+ nodes, valid engravings) sets the new engraving slot levels.",
          "Gems: tradable gems are shared across the roster, can go on any skill, and presets are removed. T3 gems Lv. 3–10 become T4 Brilliant gems two levels lower; T4 gems keep their level. New Radiant Gem (3 × Lv. 10 Brilliant).",
        ],
      },
      {
        heading: "Combat",
        points: [
          "Domination/Endurance/Expertise are replaced by one new stat, Prowess.",
          "Ark Passive: Evolution and Leap trees are removed. You pick a Combat Style and freely spread points across Crit/Spec/Swift/Prowess.",
          "Karma and Skill Runes are removed; some rune effects move to gems and PvE damage.",
        ],
      },
      {
        heading: "Content and gold",
        points: [
          "Gold end content is now only: Serca, Belgardin (Shadow Raids) and Horizon Cathedral.",
          "Valtan → Thaemine, Kazeros raids, Kayangel, Ivory Tower and Epic Raids no longer give gold, mats or auctions (cards and honor rewards stay).",
          "After your 6 gold characters are done, the 7th+ earn bound gold. Free View Reward is removed.",
          "Removed: Chaos Dungeon, Kurzan Front, Chaos Gate, Ebony Cube, Primal Island. Chaos Rift, Guardian Raids and Haal's Hourglass move to a new system.",
        ],
      },
      {
        heading: "Everything else",
        points: [
          "Trade skills merge into one level with one material (Life Crystal); tools are removed (Legendary/Relic tools refunded in gold).",
          "Cards apply automatically as \"Representative Effects\"; no more equipping or presets.",
          "Auction House is removed; gems go on the Market. Trading via mail now uses Trust, and running low adds a Pheon fee.",
          "Sailing crews are merged by name, Pirate Coins become High Seas Coins, and Ocean Co-op gold is removed.",
          "Also removed: Stronghold Lab/research, Pet Expertise, Special Gear (Compass/Charm/Crest), Secret Maps and Guild Bloodstones. All are converted to other rewards.",
        ],
      },
    ],
  },
};
