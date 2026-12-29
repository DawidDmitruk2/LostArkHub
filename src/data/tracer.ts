import { translateUrl } from "../lib/feeds.ts";

/** Written guides for Tracer, the class added with Part 2. Korean pages open through Google Translate. */
export const TRACER_GUIDES = [
  { title: "Three builds with skill codes", blurb: "Inven Global: Celestial Bow 1/1/1 and 3/3/3, Quasar Protocol 1/1/1", url: "https://www.invenglobal.com/articles/30459/lost-ark-tracer-how-to-play-three-builds-and-use-their-skill-codes" },
  { title: "Which build to pick", blurb: "Inven Global: how the two builds differ", url: "https://www.invenglobal.com/articles/30398/lost-ark-adds-tracer-with-two-ranged-builds" },
  { title: "Celestial Bow 1/1/1 in depth", blurb: "Inven class board, December 28 (Korean)", url: translateUrl("https://www.inven.co.kr/board/lostark/6591/285") },
  { title: "What top players run", blurb: "LOAGG: engravings, cores and stats (Korean)", url: translateUrl("https://loagg.com/stats/setting/트레이서") },
];

/** YouTube videos; ids checked on December 28, 2026. */
export const TRACER_VIDEOS = [
  { id: "BiSlk8Mrl0U", title: "Belgardin gameplay", by: "espvoir" },
  { id: "VLI8WUq9Ylw", title: "Official class preview", by: "LOST ARK Korea" },
  { id: "YgA9Y22hX_I", title: "Tracer build revealed", by: "Memorizer" },
  { id: "PfWVzIgzQ8E", title: "Celestial Bow 1/1/1 guide (Korean)", by: "키므디" },
  { id: "Th62xTXieQ0", title: "Tracer A to Z (Korean)", by: "뚜빠" },
];
