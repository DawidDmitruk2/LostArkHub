/**
 * Hand-written TL;DRs for official news posts, keyed by article URL.
 * New posts get one automatically (server/autoTldr.ts); an entry here replaces it.
 * Every news card with a TL;DR here (or one saved by the site owner via /api/newstldr) gets a TL;DR button.
 * Release-notes posts are short stubs that link to the full notes page; their TL;DRs summarise that full page,
 * and `source` adds a link to it under the summary.
 */
export interface NewsTldr {
  sections: { heading: string; points: string[] }[];
  /** The full page the post links to, when the post itself is only a stub. */
  source?: { url: string; label: string };
}

export const NEWS_TLDR: Record<string, NewsTldr> = {
  "https://www.playlostark.com/en-us/news/articles/crit-the-halls-release-notes": {
    source: { url: "https://www.playlostark.com/en-us/game/releases/crit-the-halls", label: "Full Crit the Halls release notes" },
    sections: [
      {
        heading: "The big picture",
        points: [
          "December 16 update (from 08:00 UTC, about 6 h downtime): Kazeros Denouement Extreme, the new Stacked Crit Hit system with class changes to match, and the Winter Festival.",
        ],
      },
      {
        heading: "Kazeros Raid: Denouement Extreme",
        points: [
          "Harder, time-limited version of Denouement Gate 2: Dec 16 → Jan 13, 2027.",
          "Normal 1730 / Hard 1770, 8 players, 1 entry per roster per week (shared between difficulties), unlimited resurrections.",
          "Rewards: Normal 20,000 gold + 150 Light and Darkness Coins, Hard 50,000 gold + 200 coins. Full gold even on non-gold-earners.",
          "First clear (once per roster, any difficulty): Leap Legendary Card Selection Pack III, Epic Astrogem chest, Astrogem reset ticket, 100 Light and Darkness Coins and a Chaos Coin.",
          "Spend coins at Nunet on cores, Relic engraving pouches, Astrogems and honing mats. Lightning, Light and Darkness and Chaos Coins all stop working Jan 13.",
          "The Ancient Core Selection Chest needs both Act 3 and Denouement Extreme cleared.",
        ],
      },
      {
        heading: "Stacked Crit Hit",
        points: [
          "Crit Rate above 100% is no longer wasted: the excess is your chance to add the crit bonus damage again (and again past 200% and 300%).",
          "Example: 120% Crit Rate with 250% Crit Damage always crits for 250%, with a 20% chance to hit for 400%.",
          "On-crit effects still trigger only once. It doesn't work in Paradise or with Blunt Thorn.",
          "Blunt Thorn: Evolution-Type Damage up to 19% (was 15%) and no cap on converted Crit Rate, but the conversion drops to 120/140% (was 125/150%).",
          "The Character Info window now shows Crit Rate above 100%, and the Combat Analyzer tracks Stacked Crit Hits.",
        ],
      },
      {
        heading: "Class changes",
        points: [
          "Many skills with +100% Crit Rate now give +80%, with several Ark Passives buffed (Scrapper, Deadeye, Artillerist, Sharpshooter, Gunslinger, Deathblade and more).",
          "Glaivier: many Crit Rate bonuses become guaranteed crits that gain +0.6% damage per 1% Crit Rate.",
          "Arcanist: Cull now gives +20% Crit Rate instead of +100%; Empress Ruin Skill damage goes up to 25% (was 20%).",
          "Supports (Bard, Paladin, Valkyrie, Artist): the +10% party damage brands last longer on most skills.",
          "Paladin and Valkyrie: Heavenly Blessings and Seraphic Leap cooldown 36 s → 30 s, Wrath of God and Seraphic Oath 27 s → 30 s.",
          "Dimensionalist is nerfed: Minute Hand Skills and Rift Cutter -5% damage, and a weaker Twisted Timeline (17P) core.",
        ],
      },
      {
        heading: "Events and shop",
        points: [
          "Winter Festival (Dec 16 → Jan 20): 10 Shining Snowflake Coins each from a daily Chaos Dungeon and Guardian Raid, up to 140 a week. Trade for a Relic engraving pouch (1720+), Astrogems, card packs and mats; coins expire when it ends.",
          "Illios Island New Year event (Dec 31, 11:30 PM → Jan 13): two quests for a Legendary card pack, an Ancient Astrogem chest, Menelik's Tomes and the 2027 emoticon pack.",
          "New Memories of Winter collection, plus returning Winter Night, Monarch and Squad skins for every class (Dec 16 → Jan 13). General Moko pet: Dec 23 → Jan 6.",
        ],
      },
    ],
  },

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

  "https://www.playlostark.com/en-us/news/articles/echoes-of-thunder-release-notes": {
    source: { url: "https://www.playlostark.com/en-us/game/releases/echoes-of-thunder", label: "Full Echoes of Thunder release notes" },
    sections: [
      {
        heading: "The big picture",
        points: [
          "November 18 update (6 h downtime): Kazeros Act 3 Extreme, the 8-week Vestiges of the End event, PvE buffs for 21 specs.",
          "Nightmare is removed from both Act 3 Extreme and Denouement Extreme; they run in Normal and Hard only.",
        ],
      },
      {
        heading: "Kazeros Raid: Act 3 Extreme",
        points: [
          "Act 3 Extreme: Nov 18 → Dec 16. Denouement Extreme follows: Dec 16 → Jan 13, 2027.",
          "Normal 1730 / Hard 1770, 8 players, 1 entry per roster per week, unlimited resurrections.",
          "Rewards: Normal 20,000 gold + 150 Thunder Coins, Hard 50,000 gold + 200 Thunder Coins. Full gold even on non-gold-earners.",
          "Thunder Coins buy cores, Relic engraving pouches, Astrogems and T4 mats at the Kazeros Extreme Crafting NPC (until Jan 13). Ancient Core Selection Chest needs both Act 3 and Denouement Extreme cleared.",
        ],
      },
      {
        heading: "Vestiges of the End (event)",
        points: [
          "4-player boss rush of old bosses, Nov 18 → Jan 13. Normal 1730 / Hard 1770. Unlimited entries, no enrage, free unlimited revives.",
          "A new level unlocks each week: Celestial Sentinel, Morphe, Prokel, Ashtarot, Firehorn, Lauriel.",
          "First clear of each level per character: Normal 10k gold bar + mats, Hard 20k gold bar + double mats (Hard also gives the Normal reward).",
          "18 roster-wide challenges (3 per level) unlock Astrogems, Relic engraving pouch, bracelet rework tickets, the title \"Daydream\" and an MVP background.",
          "Not end content: doesn't use your weekly gold count.",
        ],
      },
      {
        heading: "Balance (all buffs)",
        points: [
          "PvE damage up for 21 specs across 14 classes, e.g. Pistoleer +6%, Artillerist (both) +5%, Drizzle +5%, Arthetinean Skill +5%, Phantom Beast Awakening +5%, Rage Hammer, Control, Peacemaker, both Shadowhunter specs, Ferality +4%.",
        ],
      },
      {
        heading: "Events, shop and QoL",
        points: [
          "Soft Bean Harvest (Nov 18 → Dec 16): Full-Moon Tokens from daily Chaos Dungeon / Guardian Raid for mats, Astrogems, Lion Mask mount and Mokoko pets. Tokens expire Dec 16.",
          "Rice Cake Embers in Kurzan Front and Chaos Rift (gold up to 300k, silver, Relic engravings).",
          "New cosmetics: Neria's Wardrobe streetwear and Firmamental Navigator outfits.",
          "QoL: Paradise auto-proceed, Atropine usable right after Awakening Potion, instant mount summons (summon motions refunded 5,000 points each).",
        ],
      },
    ],
  },
  "https://www.playlostark.com/en-us/news/articles/arbiter-of-death-release-notes": {
    source: { url: "https://www.playlostark.com/en-us/game/releases/arbiter-of-death", label: "Full Arbiter of Death release notes" },
    sections: [
      {
        heading: "The big picture",
        points: [
          "October 21 update: new Shadow Raid Belgardin, the new Vambraces slot, and 1770+ tiers of Chaos Rift, Guardian's Shade, Haal's Hourglass and Chaos Gate.",
          "Spanish language support ends with this update (prep for the move to Smilegate in early 2027).",
        ],
      },
      {
        heading: "Shadow Raid: Belgardin",
        points: [
          "Do the prologue \"A Sprouting Seed\" (Journey's Footsteps, Cadarum Islands) once per roster, then raid right away.",
          "8 players. Normal 1750 / Hard 1770 / Nightmare 1780. Shares end-content gold count. Gate save and shared revive pool.",
          "New mechanic, Holding Just Guard: hold G against certain attacks.",
          "Drops Vambraces limit-break mats (Spectral Shade from Normal, Deathly Hand from Hard/Nightmare), Ark Grid cores and gold. Hard/Nightmare guarantee an Ancient core after a bad-luck streak.",
          "Matching mode (1750, solo or partial parties): Normal rewards, gold paid half bound, no auction.",
        ],
      },
      {
        heading: "Vambraces (new gear slot)",
        points: [
          "Opens at item level 1750. Epic Vambraces drop on your first Gate 2 clear, any difficulty. Character-bound, has Atk and Defense, no item level or quality.",
          "Hone with normal T4 mats (no books) up to Ancient +25. Limit Break at +10, +15 and +20 raises the grade (Epic → Legendary → Relic → Ancient).",
          "+10/+15 breaks take Spectral Shade (1 Deathly Hand = 2 Shades); +20 needs Deathly Hand.",
        ],
      },
      {
        heading: "1770+ content",
        points: [
          "Chaos Rift Abyssal Reversal 3, Guardian's Shade Stage 3 and Haal's Hourglass Stage 3 at 1770, with better rewards (Fate Ember gold rolls are at least 50k).",
          "New 1770+ Chaos Gate bracket; Field Boss Sevek Atun gives slightly more mats at 1770+.",
          "Honing Material Exchange: turn 2 bound mats into 1 roster-bound pouch to move mats between characters (1780+).",
          "New Tremor books [12-15] and [16-19] from Belgardin Hard/Nightmare.",
        ],
      },
      {
        heading: "Events and shop",
        points: [
          "Belgardin Conquest (to Dec 2): clear missions for growth chests; Hard/Nightmare tokens buy the \"Croce\" and \"Herald of Death\" titles.",
          "Arktoberfest (to Nov 18): daily Chaos Dungeon / Guardian Raid tokens for mats, Astrogems and engravings.",
          "Dimensionalist 4th Anniversary skins and a Neria's Wardrobe resale. Inanna's Blessing leaves the store on Nov 18.",
          "QoL: bulk-use up to 999 items, skill tooltips include gem and Vambrace Atk bonuses.",
        ],
      },
    ],
  },
  "https://www.playlostark.com/en-us/news/articles/dimensions-unbound-release-notes": {
    source: { url: "https://www.playlostark.com/en-us/game/releases/dimensions-unbound", label: "Full Dimensions Unbound release notes" },
    sections: [
      {
        heading: "The big picture",
        points: [
          "September 16 update: new class Dimensionalist (male Specialist), a T3 → T4 progression overhaul, raid gold cuts, and balance changes for every class.",
        ],
      },
      {
        heading: "Faster path to Tier 4",
        points: [
          "Normal honing now starts at Tier 4 Relic gear; T3 Akkan gear can't be normally honed any more.",
          "South Kurzan world quest gives a 1600 Honor Brand set. The North Kurzan \"The Way Forward\" chest is now +10 T4 gear (1640) instead of +0 (1590).",
          "Exchange old T3 mats for T4 at the Honing Material Exchange NPC. T3 mats are removed from most content rewards.",
          "Powerpass is now only the South Rimeria II pass (straight to 1660).",
          "Advanced Honing is cheaper and gives more Ancestor's Grace. Growth Boost shop adds Astrogems and T4 books.",
        ],
      },
      {
        heading: "Gold changes",
        points: [
          "Gold cut: Act 4 (Hard 42k → 38k total, Normal 33k → 27k), Denouement (Hard 52k → 48k, Normal 40k → 32k), Serca Normal 35k → 32k.",
          "Thaemine gold becomes fully roster-bound (same totals).",
          "Cheaper \"View More\" bonus chests for Act 3, Act 4 and Denouement.",
        ],
      },
      {
        heading: "Content and events",
        points: [
          "Guardian's Shade adds 7 more guardians (15 in weekly rotation), with Counter/Perfect Block patterns and easier mechanics.",
          "Jump-Up Boost (Mokoko Base Camp) and Rapid Growth: pick a 1660+ character and get milestone rewards up to 1720 (until Jan 20, 2027).",
          "Maharaka returns with daily mini-games; Cahni Racing weekly races; Paradise Season 4 orbs buffed.",
          "Ark Pass: Tenebrous Judge (to Nov 11).",
        ],
      },
      {
        heading: "Balance",
        points: [
          "Ark Passive and Ark Grid core tuning for all 27 classes (Soulfist skill visuals reworked too). The list is very long, so check the full notes for your class.",
        ],
      },
    ],
  },
  "https://www.playlostark.com/en-us/news/articles/the-bitter-cold-release-notes": {
    source: { url: "https://www.playlostark.com/en-us/game/releases/the-bitter-cold", label: "Full Bitter Cold release notes" },
    sections: [
      {
        heading: "Kazeros Raid: Act 2 Extreme",
        points: [
          "August 12 update. Extreme Brelshaza, open Aug 12 → Sep 16.",
          "Normal 1720 / Hard 1750 / Nightmare 1770, 8 players, 1 entry per roster per week (shared). One personal revive in Normal/Hard, none in Nightmare.",
          "Rewards: Normal 20,000 gold + 150 Coins of Fire and Ice; Hard and Nightmare 45,000 gold + 200 coins. Paid even to non-gold-earners.",
          "First Nightmare clear: Legendary title \"Lord of the Bitter Cold\".",
        ],
      },
      {
        heading: "Shop and notes",
        points: [
          "Panda World avatar, Panda Ride mount and Panda pet (to Sep 16). 2025 Swimsuit skins return, now with Guardianknight.",
          "No attendance event this month because of the server merge; it returns in September.",
        ],
      },
    ],
  },
  "https://www.playlostark.com/en-us/news/articles/lost-ark-2026-roadmap-part-4": {
    sections: [
      {
        heading: "October",
        points: [
          "Belgardin, Arbiter of Death: new 8-player, 2-gate raid with a prelude. Normal 1750 / Hard 1770 / Nightmare 1780.",
          "New Bracer (Vambraces) gear from the raid, upgraded with Specter's Shadow (Normal) or Hand of Death (Hard/Nightmare).",
          "Neria's Wardrobe resale and a Belgardin Conquer event.",
        ],
      },
      {
        heading: "November",
        points: [
          "Kazeros Act 3: Extreme.",
          "Vestiges of the End: 8-week multi-boss event, no enrage, unlimited respawns. Normal 1730 / Hard 1770. One boss unlocks per week for 6 weeks, then 2 catch-up weeks. 18 roster-wide challenge missions.",
          "Extreme event shop.",
        ],
      },
      {
        heading: "December",
        points: ["Kazeros Denouement: Extreme.", "2026 Winter skin."],
      },
    ],
  },
  "https://www.playlostark.com/en-us/news/articles/lost-ark-in-the-west": {
    sections: [
      {
        heading: "What's happening",
        points: [
          "Amazon Game Studios stops running Lost Ark in the West in early 2027. Smilegate (the developer) takes over publishing. The game is not shutting down.",
          "Updates and events continue as normal until then. There will be a maintenance window on transition day.",
        ],
      },
      {
        heading: "What carries over",
        points: [
          "Your Steam account, characters, progression, items, purchases and wallet (Royal/Blue Crystals, gold, silver) transfer at 100%.",
          "Preset, ship and stronghold names, memos, chat macros and penalty history also carry over.",
          "On first login after the move you link Steam to Smilegate and accept their Terms of Service. No reinstall needed.",
        ],
      },
      {
        heading: "What does NOT carry over",
        points: [
          "In-game mail (claim anything you want to keep before the transition), chat history, friend and blacklist memos, guild member memos, stronghold gift messages.",
        ],
      },
      {
        heading: "Things to know",
        points: [
          "You can opt out of the data transfer, but then you'd start from scratch under Smilegate. The opt-out page is linked in the post.",
          "Subscriptions like Crystalline Aura get cancelled before the move; don't buy long-term subs. Royal Crystal purchases and currency exchange will be disabled closer to the date.",
          "From Aug 26, Crystalline Aura, T4 Founder's Packs and the Abyssal Support Pack leave Steam. No refunds from Amazon.",
          "Spanish was removed in October; the game is English-only in the West.",
          "Smilegate takes over playlostark.com; Amazon stops running the socials and Discord.",
        ],
      },
    ],
  },
};
