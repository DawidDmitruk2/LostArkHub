/**
 * The roster you share on Discord is plain text, edited like a Discord message. A line that starts with the name of a
 * character from the planner gets its class icon, and its item level follows the planner. Anyone else gets an icon by
 * starting the line with their class, like ":bard: Name - 1710". Links are written [text](address);
 * the address "bible" stands for your roster page on lostark.bible.
 */
import { CLASSES } from "../data/classes.ts";
import { goldRaidCount, regionOf, type Character, type PlannerState } from "./planner.ts";
import { ROSTER_ORIGIN } from "./roster.ts";

export interface RosterCard {
  text: string;
  /** When it was last edited (ms), on the site or in Discord: the newest edit wins. */
  editedAt?: number;
}

/** What the bot asks for in a server: View Channels, Send Messages and Manage Webhooks (to post under the user's name). */
export const BOT_PERMISSIONS = "536873984";

/** Discord's limit for one message. */
export const MAX_TEXT = 2000;

export function loadRosterCard(v: unknown): RosterCard | null {
  const c = v as Partial<RosterCard> | null | undefined;
  return c && typeof c.text === "string" ? { text: c.text.slice(0, MAX_TEXT), ...(typeof c.editedAt === "number" ? { editedAt: c.editedAt } : {}) } : null;
}

const LINK = /\[([^\]]+)\]\(<?(https?:\/\/[^\s)>]+|bible)>?\)/g;
const TOKEN = /^\s*:([\w ]+):\s*/;
const squash = (s: string) => s.toLowerCase().replace(/[\s_]/g, "");
const classByToken = new Map(CLASSES.map((c) => [squash(c.name), c.name]));
/** The name of a class's emoji in Discord, and of its picture in public/classes/emoji/. */
export const emojiName = squash;

/** For comparing names: "Lightsout" also finds Lightsóut. Keeps the length. */
const fold = (s: string) => s.replace(/[\u00c0-\u024f]/g, (c) => c.normalize("NFD")[0]).toLowerCase();

type Chars = Pick<Character, "name" | "className" | "ilvl">[];

/** The planner character a line starts with. */
function charOf(line: string, chars: Chars): Chars[number] | undefined {
  const typed = line.replace(TOKEN, "").trimStart();
  const s = fold(typed);
  /** ":bard: Lightsout" isn't the Breaker Lightsóut from the planner. */
  const typedClass = classByToken.get(squash(TOKEN.exec(line)?.[1] ?? ""));
  const exact = (c: Chars[number]) => Number(typed.toLowerCase().startsWith(c.name.toLowerCase()));
  return chars
    .filter((c) => c.name && s.startsWith(fold(c.name)) && !/^[\p{L}\p{N}]/u.test(s.slice(c.name.length)) && (exact(c) || !typedClass || !c.className || typedClass === c.className))
    .sort((a, b) => b.name.length - a.name.length || exact(b) - exact(a))[0];
}

/** Classes that fit what was typed so far, best first: "bre" finds Breaker. */
export function findClasses(typed: string): string[] {
  const q = squash(typed);
  const names = CLASSES.map((c) => c.name).sort();
  return [...names.filter((n) => squash(n).startsWith(q)), ...names.filter((n) => !squash(n).startsWith(q) && squash(n).includes(q))];
}

/** The headings, like "-----Bench-----", with the line they are on. */
export const sectionsOf = (text: string): { title: string; line: number }[] =>
  text.split("\n").flatMap((l, line) => {
    const title = /^\s*-{2,}\s*(.*?[^-\s].*?)\s*-{2,}\s*$/.exec(l)?.[1];
    return title ? [{ title, line }] : [];
  });

/** Puts a character at the end of a section (the n-th; else the last one). A line that already starts with that name is replaced. */
export function addToRoster(text: string, c: { name: string; className: string; ilvl?: number }, section?: number): string {
  const line = `${`:${squash(c.className)}:`} ${characterLine(c)}`;
  if (!text.trim()) return `My roster\n\n${line}`;
  const lines = text.split("\n");
  const there = lines.findIndex((l) => charOf(l, [c]));
  if (there >= 0) {
    lines[there] = line;
    return lines.join("\n");
  }
  const sections = sectionsOf(text);
  const next = section === undefined ? undefined : sections[section + 1];
  let at = next ? next.line : lines.length;
  while (at > 0 && !lines[at - 1].trim()) at--;
  lines.splice(at, 0, line);
  return lines.join("\n");
}

export interface RosterLine {
  className?: string;
  parts: { text: string; url?: string }[];
}

/** The text as it is shown: class icons and links worked out, line by line. */
export function parseRoster(text: string, chars: Chars, bible: string): RosterLine[] {
  return text.split("\n").map((raw) => {
    const typed = classByToken.get(squash(TOKEN.exec(raw)?.[1] ?? ""));
    const line = typed ? raw.replace(TOKEN, "") : raw;
    const className = typed ?? charOf(line, chars)?.className;
    const parts: RosterLine["parts"] = [];
    let at = 0;
    for (const m of line.matchAll(LINK)) {
      if (m.index > at) parts.push({ text: line.slice(at, m.index) });
      parts.push({ text: m[1], url: m[2] === "bible" ? bible : m[2] });
      at = m.index + m[0].length;
    }
    if (at < line.length) parts.push({ text: line.slice(at) });
    return { ...(className ? { className } : {}), parts };
  });
}

/** The text as a Discord message; `icon` gives the emoji of a class. Links go in <> so Discord doesn't add a preview below. */
export function discordText(text: string, chars: Chars, bible: string, icon: (className: string) => string): string {
  return parseRoster(text, chars, bible)
    .map((l) => (l.className ? icon(l.className) : "") + l.parts.map((p) => (p.url ? `[${p.text}](<${p.url}>)` : p.text)).join(""))
    .join("\n");
}

export const characterLine = (c: Chars[number]) => (c.ilvl ? `${c.name} - ${Math.floor(c.ilvl)}` : c.name);

/** Raises item levels that went up in the planner. Never lowers one: you may have typed a newer one yourself. */
export function updateLevels(text: string, chars: Chars): string {
  return text
    .split("\n")
    .map((line) => {
      const c = charOf(line, chars);
      if (!c?.ilvl) return line;
      const from = fold(line).indexOf(fold(c.name)) + c.name.length;
      const now = Math.floor(c.ilvl);
      return line.slice(0, from) + line.slice(from).replace(/\b\d{4}(\.\d+)?\b/, (old) => (now > Number(old) ? String(now) : old));
    })
    .join("\n");
}

/** For /sync: gives these characters exactly their item level, also where the line had none. Every other line stays as it is. */
export function setLevels(text: string, chars: Chars): string {
  return text
    .split("\n")
    .map((line) => {
      const c = charOf(line, chars);
      if (!c?.ilvl) return line;
      const from = fold(line).indexOf(fold(c.name)) + c.name.length;
      const [name, rest] = [line.slice(0, from), line.slice(from)];
      const level = String(Math.floor(c.ilvl));
      // The item level, or else whatever number is in its place (a typo like "- 17811").
      const old = [/\b\d{4}([.,]\d+)?\b/, /(?<=^\s*[-–—:|·]\s*)\d+([.,]\d+)?(?![\p{L}\d])/u].find((r) => r.test(rest));
      return name + (old ? rest.replace(old, level) : ` - ${level}${rest.replace(/^[\s:-]+$/, "")}`);
    })
    .join("\n");
}

/** Planner characters that aren't in the text yet. */
export const missingFrom = <T extends Chars[number]>(text: string, chars: T[]): T[] => {
  const there = new Set(text.split("\n").map((l) => charOf(l, chars)?.name));
  return chars.filter((c) => !there.has(c.name));
};

const byLevel = (chars: Character[]) => [...chars].sort((a, b) => (b.ilvl ?? 0) - (a.ilvl ?? 0));

export const ROSTER_LINK = "[Full roster](bible)";
/** Your roster page on lostark.bible, found by your highest character. */
export function rosterUrl(state: PlannerState): string {
  const main = byLevel(state.characters)[0];
  return main ? `${ROSTER_ORIGIN}/character/${regionOf(state, main)}/${encodeURIComponent(main.name)}/roster` : ROSTER_ORIGIN;
}

/** A first version to edit: the highest item level is the main, characters with gold raids are gold earners. */
export function defaultRoster(state: PlannerState): RosterCard {
  const [main, ...rest] = byLevel(state.characters);
  const section = (title: string, chars: Character[]) => (chars.length ? [`-----${title}-----\n${chars.map(characterLine).join("\n")}`] : []);
  const text = [
    "My roster",
    ROSTER_LINK,
    ...section("MAIN", main ? [main] : []),
    ...section("Gold earners", rest.filter((c) => goldRaidCount(c) > 0)),
    ...section("Bench", rest.filter((c) => goldRaidCount(c) === 0)),
  ];
  return { text: text.filter(Boolean).join("\n\n").slice(0, MAX_TEXT) };
}
