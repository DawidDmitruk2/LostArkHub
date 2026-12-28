/**
 * Guides for the three newest raids, ordered oldest to newest release. Summarised from the Maxroll gate guides
 * (Sept–Oct 2026). Verify against the linked guides after balance patches.
 */

export interface Mechanic {
  /** HP bar / phase marker, e.g. "x240". */
  at?: string;
  name: string;
  tip: string;
}

/** Minimum DPS to beat the enrage timer: whole team and per DPS player (supports excluded). */
export interface MinDps {
  team: number;
  player: number;
}

export interface Gate {
  name: string;
  boss: string;
  /** Monster type and elemental weakness of this gate's boss. */
  bossType?: string;
  weakness?: string;
  /** Per difficulty, from the community boss-data sheet (MIN_DPS_SHEET). */
  minDps?: { normal: MinDps; hard: MinDps; nightmare: MinDps };
  hard: Mechanic[];
  /** What changes in Nightmare compared to Hard. */
  nightmare: string[];
}

export interface RaidGuide {
  slug: string;
  name: string;
  kind: string;
  /** Labels used in-game for the two difficulties covered here. */
  labels: { normal?: string; hard: string; nightmare: string };
  ilvl: { normal: number; hard: number; nightmare: number };
  intro: string;
  general: string[];
  nightmareGeneral: string[];
  gates: Gate[];
  links: { label: string; href: string }[];
}

/** Community sheet with boss HP and minimum team / individual DPS per raid and difficulty. */
export const MIN_DPS_SHEET = "https://docs.google.com/spreadsheets/u/0/d/19r5A56C8USONYF3AHfCZ8TLgrHuzenEuYH9I21OpTQo/htmlview#gid=1184662701";

/** 205_511_399 -> "206M", 1_375_452_007 -> "1.38B". */
export const fmtDps = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : `${Math.round(n / 1e6)}M`);

export const RAID_GUIDES: RaidGuide[] = [
  {
    slug: "cathedral",
    name: "Horizon Cathedral",
    kind: "Abyssal Dungeon",
    labels: { normal: "Level 1", hard: "Level 2", nightmare: "Level 3" },
    ilvl: { normal: 1700, hard: 1720, nightmare: 1750 },
    intro:
      "Archbishop Arcenos and his mutated form. A bell-and-guard fight: most patterns are about aiming the boss at the bell or timing Just Guards. Difficulties are called Level 1–3 in-game.",
    general: [
      "Revives are unlimited, but you can only revive 10 seconds after dying. If the whole party is down at once it's a wipe.",
      "Both bosses can be taunted.",
      "Depleting the purple stagger bar gives a long damage window. Save burst for it.",
    ],
    nightmareGeneral: [
      "Item level 1750 (Level 2 is 1720).",
      "No new mechanics: Level 3 uses the same patterns, so the Level 2 guide applies as-is. Expect less room for mistakes.",
      "Gold goes up to 50,000 from 40,000, with more Graced Shards.",
    ],
    gates: [
      {
        name: "Gate 1",
        boss: "Archbishop Arcenos",
        bossType: "Humanoid",
        weakness: "Dark",
        minDps: { normal: { team: 518_681_257, player: 172_893_752 }, hard: { team: 1_127_469_903, player: 375_823_301 }, nightmare: { team: 1_903_875_911, player: 634_625_304 } },
        hard: [
          { at: "x180", name: "Bell charge", tip: "Lure the charge into the bell to break it. Missing it causes a huge explosion; Time Stop or Hyper Awakening saves you." },
          { at: "x160", name: "DPS check", tip: "You have 38 seconds. Just Guard the bell hit, then dodge the orb explosions. The bell pattern gets an enhanced version after this point." },
          { at: "x100", name: "Shield & flashes", tip: "Split to the safe spot matching your color. Gold flash = Just Guard, white flash = Spacebar." },
          { at: "x60", name: "Counter & Just Guard", tip: "Just Guard the hammer slam and stay out of the middle. Jumping boss = Just Guard, charging boss = Counter." },
          { name: "Critical Shock", tip: "At 3 stacks of this 30s debuff a hammer drops on you. Walk away from your team." },
        ],
        nightmare: ["Same patterns as Level 2. Only the item level and rewards change."],
      },
      {
        name: "Gate 2",
        boss: "Vanguard of Fanaticism",
        bossType: "Humanoid",
        weakness: "Dark",
        minDps: { normal: { team: 520_794_372, player: 173_598_124 }, hard: { team: 1_160_664_734, player: 386_888_245 }, nightmare: { team: 1_996_590_848, player: 665_530_283 } },
        hard: [
          { at: "50%", name: "Overlapping shockwaves", tip: "Just Guard single shockwaves and stay out of overlaps." },
          { at: "50%", name: "Bell variant", tip: "Dodge puddles and the AoE, dash to the bell for the shockwave and spread the two line-targeted players." },
          { at: "100%", name: "Tuning forks", tip: "Stand on your x3 spot and Just Guard toward the next player clockwise. Aiming at the boss triggers a massive AoE. Failing the DPS check wipes." },
          { name: "Bell destruction", tip: "When the stagger bar breaks, destroy the bell to extend the damage window." },
          { name: "Counters", tip: "A silly-walk counter, plus a co-op counter when the bell turns red." },
        ],
        nightmare: ["Same patterns as Level 2. Only the item level and rewards change."],
      },
    ],
    links: [
      { label: "Nexus guide", href: "https://www.lostark.nexus/horizoncathedral" },
      { label: "Maxroll Gate 1", href: "https://maxroll.gg/lost-ark/abyssal-dungeons/horizon-cathedral-gate-1-guide" },
      { label: "Maxroll Gate 2", href: "https://maxroll.gg/lost-ark/abyssal-dungeons/horizon-cathedral-gate-2-guide" },
      { label: "Memorizer video guide", href: "https://www.youtube.com/watch?v=x1YOvmREC7A" },
    ],
  },
  {
    slug: "serca",
    name: "Serca",
    kind: "Shadow Raid",
    labels: { hard: "Hard", nightmare: "Nightmare" },
    ilvl: { normal: 1710, hard: 1730, nightmare: 1740 },
    intro:
      "Serca, the Witch of Pain, then her transformation Corvus Tul Rak. Gate 1 is tile-reading and bingo; Gate 2 is all about detection timing.",
    general: [
      "Revives: Hard starts with 2, +1 every 3 minutes. If everyone dies at once it's a wipe.",
      "Brawl: after the purple stagger bar breaks you get a 10s DPS window (+50% damage), then a guard phase. More guarders = more time (4 players +10s, 3 +6s, 2 +4s, 1 +2s).",
      "Hard and Nightmare both drop Agony Thorn for Tier 4 gear.",
    ],
    nightmareGeneral: [
      "Item level 1740 (Hard is 1730).",
      "You start with 0 revives instead of 2.",
      "Gate 1 adds a Timed Bomb on a random player through most patterns.",
      "Gate 2 detections use different, earlier tells and punish failure harder.",
    ],
    gates: [
      {
        name: "Gate 1",
        boss: "Serca",
        minDps: { normal: { team: 616_534_196, player: 205_511_399 }, hard: { team: 1_282_613_246, player: 427_537_749 }, nightmare: { team: 1_990_235_589, player: 663_411_863 } },
        hard: [
          { at: "x270–200", name: "Laser & traps", tip: "Find the empty row between the yellow squares and saws. Bait the laser away from the group." },
          { at: "x240", name: "Spike guard", tip: "Guard 4 times, stepping one tile forward between guards. Cleanse anyone who gets stunned." },
          { at: "x200", name: "Spiked walls", tip: "Dodge the checkered yellow spiked squares." },
          { at: "x200–100", name: "Bomb bingo", tip: "Find the tile no bomb overlaps and stay on it." },
          { at: "x100", name: "Safe zone", tip: "Pair up in safe spots and rotate clockwise. Step on the white square once it turns green and hold it." },
          { at: "x100–0", name: "Maiden bingo", tip: "Find the safe tile again and counter Serca when she teleports." },
          { name: "Counters", tip: "S, Nail and Circle counters each have their own timing cue. Learn the three wind-ups." },
        ],
        nightmare: [
          "Timed Bomb: a random player gets a red bomb that explodes after 5 seconds, knocking back and heavily damaging anyone nearby (the carrier is unharmed).",
          "Spike guard: the bomb carrier moves across to a different safe spot to split off.",
          "Spiked walls: the bomb is given twice. Carrier goes top, team goes bottom (or vice versa).",
          "Bomb bingo: the carrier takes a different safe tile, or shares very carefully.",
          "Safe zone: only one white square instead of two.",
          "Maiden bingo: the carrier separates from the group.",
        ],
      },
      {
        name: "Gate 2",
        boss: "Corvus Tul Rak",
        minDps: { normal: { team: 794_709_598, player: 264_903_199 }, hard: { team: 1_653_283_136, player: 551_094_379 }, nightmare: { team: 2_565_404_054, player: 855_134_685 } },
        hard: [
          { at: "x285", name: "First detection", tip: "Press Spacebar on the red flash, then stand opposite the wing swipe. Detections repeat about every 30 seconds." },
          { at: "x240", name: "Find the clone #1", tip: "Check clones from your x3 spot: the one that doesn't attack is real. Ping it, guard, then move one clock spot up (raised sword) or down (lowered sword)." },
          { at: "x190", name: "Guard / counter chain", tip: "In, Out, 2 Guards, dodge the frontal, Counter, Guard. Clearing it gives the Shadow Skill battle item." },
          { at: "x120", name: "Find the clone #2", tip: "Fakes have a sword cursor and red outline. Ping the real one, dodge the puddle, stand still through the red AoE. Then 30s of DPS with puddles at 20s and 10s." },
          { at: "x60", name: "Triangle detection", tip: "Spacebar on the red flash, memorize the Pac-Man safe order, then stagger fast." },
          { name: "Failed detection", tip: "Gives Seal (30s, max HP down to 50%) and Bound, which stacks permanently and kills at 10." },
        ],
        nightmare: [
          "Detection timing changes: after the gray pulse, count two wing flaps, then Spacebar (instead of reacting to the red flash). Applies to x285 and x60.",
          "Seal drops max HP to 30% instead of 50%.",
          "Bound kills at 5 stacks instead of 10, so you can afford very few misses.",
          "Extra Spacebar tells: when Corvus stops spinning in the air, when he pulls the sword out of the ground and when both arms stretch behind him (each has a fake-out first).",
          "Retaliate: keep attacking to provoke it, then press A to grapple back down.",
        ],
      },
    ],
    links: [
      { label: "Nexus guide", href: "https://www.lostark.nexus/serca" },
      { label: "Maxroll Gate 1", href: "https://maxroll.gg/lost-ark/shadow-raids/shadow-raid-serca-gate-1-guide" },
      { label: "Maxroll Gate 2", href: "https://maxroll.gg/lost-ark/shadow-raids/shadow-raid-serca-gate-2-guide" },
      { label: "Memorizer Gate 1 video", href: "https://www.youtube.com/watch?v=-YYQWnehRTY" },
      { label: "Memorizer Gate 2 video", href: "https://www.youtube.com/watch?v=dTFQ2z28_fg" },
    ],
  },
  {
    slug: "belgardin",
    name: "Belgardin",
    kind: "Shadow Raid",
    labels: { hard: "Hard", nightmare: "Nightmare" },
    ilvl: { normal: 1750, hard: 1770, nightmare: 1780 },
    intro:
      "The newest Shadow Raid. Built around guard timing, coffins and a lot of split-party staggers. Most wipes come from Chaos stacks and the Gate 2 slingshot.",
    general: [
      "Revives: Hard starts with 2, and you gain 1 more every 3 minutes. One player can use several. If everyone dies at once it's a wipe, even with revives left.",
      "Chaos stacks come from failed guards and line explosions. On Hard you die at 10 stacks.",
      "Each boss hit gives an attack-down debuff (-5% per stack on Hard, max 15).",
      "Brawl phases: hold Guard as the circle reaches the inner ring, then do the 4-player co-op counter for extra time.",
    ],
    nightmareGeneral: [
      "Item level 1780 (Hard is 1770).",
      "You start with 0 revives instead of 2 (still +1 every 3 minutes).",
      "Chaos stacks kill at 6 instead of 10. Treat every failed guard as serious.",
      "Attack-down debuff is -10% per stack, max 7 (Hard: -5%, max 15).",
    ],
    gates: [
      {
        name: "Gate 1",
        boss: "Belgardin",
        minDps: { normal: { team: 2_898_861_326, player: 483_143_554 }, hard: { team: 4_614_275_191, player: 769_045_865 }, nightmare: { team: 8_252_712_044, player: 1_375_452_007 } },
        hard: [
          { at: "x270", name: "Coffins & ghosts", tip: "Stagger the coffin from your x3 spot and hide behind it. Aim the laser at the ghosts; if they reach the boss, run to the arena edge before the explosion." },
          { at: "x240", name: "Guard & lines", tip: "Guard about 2 seconds after the yellow flash. Coffins go Counter, Counter, Guard, Counter. Don't stand on lines; failed guards and line hits add Chaos." },
          { at: "x195", name: "Square DPS", tip: "Hold your skills until the orange line shows up. Dodge the lasers. The boss loops three attack sets in order, so learn the cycle." },
          { at: "x120", name: "Three coffins", tip: "Dodge the lines, guard the expanding telegraph and stay hugging a coffin." },
          { at: "x75", name: "Clone stagger", tip: "Stagger all three at once: Party 1 at 11 o'clock, Party 2 at 1 o'clock, two players at 6. Use the battle item in the center, do the co-op counters, then guard the orbs clockwise." },
        ],
        nightmare: [
          "Chaos death threshold drops to 6 stacks and the attack-down debuff doubles (see general changes).",
          "x75 clone counters become co-op counters, so coordinate the timing with your group.",
          "Watch for fake counters, which can show up on any counter cue.",
        ],
      },
      {
        name: "Gate 2",
        boss: "Kragma",
        minDps: { normal: { team: 2_500_740_038, player: 416_790_006 }, hard: { team: 4_017_919_728, player: 669_653_288 }, nightmare: { team: 7_186_044_677, player: 1_197_674_113 } },
        hard: [
          { at: "x360", name: "Four targets", tip: "Party 1 left, Party 2 right. Counter at your clock spot to throw shapes at the orange targets, then guard each ball twice (center, then target)." },
          { at: "x320", name: "Stagger & DPS", tip: "Kill the small adds at 11 and 1, then the big ones, then hit the boss. Re-stagger after every teleport. Pizza slices silence you; standing in a tether circle lifts you for 5s." },
          { at: "x280", name: "Red arena", tip: "Damage shrinks the red zone. Guard the yellow flash, then counter; three cycles. Supports save Hyper Awakening and shields for the raid-wide laser." },
          { at: "x240 / x140", name: "Three grabs", tip: "For side grabs stand opposite the glowing arm. For the AoE grab move fully out. Wind pushes you, and falling off the edge is death." },
          { at: "x195", name: "Side-scroller", tip: "Stagger the boss to end it. Every move triggers a red-flash arm grab. Green lines cut healing; purple lines cut stagger by 20% each." },
          { at: "x95", name: "Slingshot", tip: "Hold left-click at the end of the dial and aim away from the boss, then stagger when you land. Failing a second attempt wipes the raid." },
        ],
        nightmare: [
          "No new Gate 2 mechanics are documented. The difference is the general Nightmare rules: 0 starting revives and the 1780 item level.",
          "Holding Guard: 4+ guards is a perfect result, 1–3 gives a follow-up counter and 0 fails. Aim for all four.",
        ],
      },
    ],
    links: [
      { label: "Nexus guide", href: "https://www.lostark.nexus/belgardin" },
      { label: "Maxroll Gate 1", href: "https://maxroll.gg/lost-ark/shadow-raids/shadow-raid-belgardin-gate-1-guide" },
      { label: "Maxroll Gate 2", href: "https://maxroll.gg/lost-ark/shadow-raids/shadow-raid-belgardin-gate-2-guide" },
      { label: "Memorizer Gate 1 video", href: "https://www.youtube.com/watch?v=wyY55AEN63E" },
      { label: "Memorizer Gate 2 video", href: "https://www.youtube.com/watch?v=8tSIChVEYwg" },
    ],
  },
];
