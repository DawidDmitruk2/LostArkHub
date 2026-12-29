import { translateUrl } from "../lib/feeds";
import type { PageGuideSection } from "./guides";
import { PART2_POST } from "./transferChecklist";

const notes = (page: string) => `https://lostark-part2-notes.vercel.app/${page}.html`;
const mokoko = (page: string) => translateUrl(`https://mokoko.co.kr/guide/${page}`);
const loagg = (page: string) => translateUrl(`https://loagg.com/${page}`);

/** Memorizer's Part 2 videos, in the menu behind the "New & returning players" tile. */
export const NEW_PLAYER_VIDEOS = [
  { id: "00eaZ3p6yxo", title: "KR huge patch review" },
  { id: "3TrLY6Z0ymU", title: "Life skill changes & fusion mats" },
  { id: "snicN3tXlKg", title: "New dailies & AI Companions" },
  { id: "1o7QDRAL2f8", title: "All new progression guide" },
  { id: "AB4ptJTF8wk", title: "Things to do until the patch" },
];

/** The tile that opens the new player menu, found by title so it also works in a list the owner has edited. */
export const isNewPlayerLink = (l: { title: string }) => /^new (&|and) returning/i.test(l.title.trim());

/** Built-in links for the Part 2 Guides page, used until the owner saves their own list. "Patch notes" links explain the rules, not strategy. */
export const PART2_GUIDES: PageGuideSection[] = [
  {
    title: "Start here",
    links: [
      // Opens a menu with this link and NEW_PLAYER_VIDEOS (see isNewPlayerLink).
      { title: "New & returning players", blurb: "Mokoko beginner guide (Korean)", url: mokoko("beginner") },
      { title: "Gear transfer", blurb: "Search any item to see what it becomes in Part 2", url: notes("items") },
      { title: "What happens to your items", blurb: "Official English post: gear, accessories, gems, stones", url: PART2_POST },
      { title: "Overhaul list", blurb: "Maxroll's running list of every change", url: "https://maxroll.gg/lost-ark/news/list-of-major-overhauls-for-lost-ark-part-2-update" },
      { title: "First day checklist", blurb: "Inven Global: 15 things to do after logging in", url: "https://www.invenglobal.com/articles/30407/lost-ark-part-2-guide-equip-gems-and-unlock-companions" },
      { title: "Starting Part 2", blurb: "Mokoko guide for existing players (Korean)", url: mokoko("start") },
    ],
  },
  {
    title: "Daily",
    links: [
      { title: "Adventurer's Requests", blurb: "5 per character", url: notes("adventurers-requests") },
      { title: "Adventure Island", blurb: "Once per account", url: notes("adventure-islands") },
      { title: "Companion Expedition", blurb: "Collect and send dispatches", url: notes("companion-expedition") },
      { title: "Guild check-in", blurb: "Open the guild window", url: notes("guild") },
      { title: "Full daily & weekly list", blurb: "Korean", url: mokoko("homework") },
    ],
  },
  {
    title: "Weekly",
    links: [
      { title: "Raids", blurb: "Gold from 2 per character", url: notes("endgame") },
      { title: "Guardian Frontier", blurb: "Once per character", url: notes("guardian-frontier") },
      { title: "World Boss", blurb: "Once per account: Tue, Fri or Sun", url: notes("world-boss") },
      { title: "Golden Compass", blurb: "Pick last week's rewards", url: notes("golden-compass") },
      { title: "Paradise", blurb: "5 Elysian runs per character", url: notes("paradise") },
      { title: "Guild rewards", blurb: "100 activity points per character", url: notes("guild") },
      { title: "Aldebaran merchants", blurb: "1,000 Dookie Points per roster", url: notes("merchant-guild") },
    ],
  },
  {
    title: "Growth",
    links: [
      { title: "Upgrade order", blurb: "What to raise first at each item level (Korean)", url: mokoko("specup") },
      { title: "Magick Infusion", blurb: "Goals, when to stop, when to transmute (Korean)", url: mokoko("infuse") },
      { title: "Ark Grid", blurb: "Cores and Astrogems in Part 2 (Korean)", url: mokoko("arkgrid") },
      { title: "Refining", blurb: "Patch notes in English", url: notes("gear-polishing") },
      { title: "Slot honing", blurb: "Patch notes in English", url: notes("honing") },
      { title: "Gems", blurb: "Patch notes in English", url: notes("gems") },
      { title: "Engravings", blurb: "Patch notes in English", url: notes("engravings") },
      { title: "Cards", blurb: "Patch notes in English", url: notes("cards") },
      { title: "Sidereal Weapons", blurb: "Patch notes in English", url: notes("sidereal-weapons") },
    ],
  },
  {
    title: "Companions & materials",
    links: [
      { title: "Companions", blurb: "Who to raise and how (Korean)", url: mokoko("companion") },
      { title: "Where to get materials", blurb: "Sources for every growth material (Korean)", url: mokoko("materials") },
      { title: "Where to get gold", blurb: "All gold sources (Korean)", url: mokoko("gold-income") },
    ],
  },
  {
    title: "Calculators",
    links: [
      { title: "Slot honing calculator", blurb: "LOAGG: honing, engraving slots, gems (Korean)", url: loagg("calc/slot-honing") },
      { title: "Refining calculator", blurb: "LOAGG: refining and Sidereal Weapons (Korean)", url: loagg("calc/polishing") },
    ],
  },
];
