/**
 * The roster you share on Discord is plain text, edited like a Discord message. A line that starts with the name of a
 * character from the planner gets its class icon, and its item level follows the planner. Anyone else gets an icon by
 * starting the line with their class, like ":bard: Name - 1710". Combat power is ":dps: 4500" or ":support: 4500". Links are written [text](address);
 * the address "bible" stands for your roster page on lostark.bible.
 */
import { CLASSES } from "../data/classes.ts";
import { combatPowerFor, goldRaidCount, regionOf, type Character, type PlannerState, type Role } from "./planner.ts";
import { ROSTER_ORIGIN } from "./roster.ts";

export interface RosterCard {
  text: string;
  /** When it was last edited (ms), on the site or in Discord: the newest edit wins. */
  editedAt?: number;
}

/** What the bot asks for in a server: View Channels, Send Messages, Embed Links (for the table) and Manage Webhooks (to post under the user's name). */
export const BOT_PERMISSIONS = "536890368";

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

type Chars = Pick<Character, "name" | "className" | "ilvl" | "combatPower" | "cpByRole" | "role">[];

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

/** The end of the n-th section; without one, or for one that isn't there, the end of the text. */
function insertAt(lines: string[], section: number | undefined, line: string): void {
  const next = section === undefined ? undefined : sectionsOf(lines.join("\n"))[section + 1];
  let at = next ? next.line : lines.length;
  while (at > 0 && !lines[at - 1].trim()) at--;
  lines.splice(at, 0, line);
}

/** Puts a character at the end of a section (the n-th; else the last one). A line that already starts with that name is replaced. */
export function addToRoster(text: string, c: { name: string; className: string; ilvl?: number; power?: Power }, section?: number): string {
  const lines = text.split("\n");
  const there = lines.findIndex((l) => charOf(l, [c]));
  // Without a new number, the old one stays.
  const rest = there < 0 ? "" : afterName(lines[there], c.name);
  const ilvl = c.ilvl ? Math.floor(c.ilvl) : levelIn(rest)?.value;
  const line = `:${squash(c.className)}: ${c.name}${withPower(withLevel("", ilvl ?? null), c.power ?? powerIn(rest) ?? null)}`;
  if (!text.trim()) return `My roster\n\n${line}`;
  if (there >= 0) lines[there] = line;
  else insertAt(lines, section, line);
  return lines.join("\n");
}

export interface RosterCharacter {
  /** The line of the text it is on. */
  line: number;
  className: string;
  name: string;
  ilvl?: string;
  power?: Power;
}

/** The lines that are a character: they start with a class, or with someone from the planner. */
export function charactersIn(text: string, chars: Chars): RosterCharacter[] {
  return text.split("\n").flatMap((raw, line) => {
    const known = charOf(raw, chars);
    const className = classByToken.get(squash(TOKEN.exec(raw)?.[1] ?? "")) ?? known?.className;
    if (!className) return [];
    const typed = raw.replace(TOKEN, "").trimStart();
    const name = known ? typed.slice(0, known.name.length) : NAME.exec(typed)?.[0].trim();
    if (!name) return [];
    const rest = afterName(raw, name);
    const ilvl = levelIn(rest)?.value;
    const power = powerIn(rest);
    return [{ line, className, name, ...(ilvl ? { ilvl } : {}), ...(power ? { power } : {}) }];
  });
}

/** Changes one character's line and keeps whatever else is written on it. An empty number is taken out. `section` moves it there; "remove" deletes it. */
export function editInRoster(text: string, c: RosterCharacter, next: { name: string; ilvl: string; power?: Power }, section?: number | "remove"): string {
  const lines = text.split("\n");
  if (section === "remove") {
    lines.splice(c.line, 1);
    return lines.join("\n");
  }
  const raw = lines[c.line];
  // A new name may no longer be the planner's, so the class has to be on the line.
  const token = TOKEN.exec(raw)?.[0] ?? (next.name === c.name ? "" : `:${squash(c.className)}: `);
  const line = token + next.name + withPower(withLevel(afterName(raw, c.name), next.ilvl || null), next.power ?? null);
  if (section === undefined) lines[c.line] = line;
  else {
    insertAt(lines, section, line);
    // It was put below or above the old line.
    lines.splice(lines[c.line] === raw ? c.line : c.line + 1, 1);
  }
  return lines.join("\n");
}

export interface RosterLine {
  className?: string;
  /** `power` marks combat power: its icon goes in front. */
  /** `code` is shown in a fixed-width font, so columns line up. */
  parts: { text: string; url?: string; power?: Role; code?: true }[];
}

/** Name and item level of every character line, padded to the same width, and what else is on the line. Links stay links, so those lines are left out. */
function columnsOf(text: string, chars: Chars): Map<number, { cell: string; rest: string }> {
  const lines = text.split("\n");
  const all = charactersIn(text, chars).filter((c) => !/[[`]/.test(c.name));
  const size = (s: string) => [...s.normalize("NFC")].length;
  // Names in the game have 16 letters at most. A longer one doesn't push the others away.
  const width = Math.max(0, ...all.map((c) => size(c.name)).filter((n) => n <= 16));
  const levels = Math.max(0, ...all.map((c) => c.ilvl?.length ?? 0));
  return new Map(
    all.map((c) => {
      const cell = c.name.normalize("NFC") + " ".repeat(Math.max(0, width - size(c.name))) + (levels ? `  ${(c.ilvl ?? "").padStart(levels)}` : "");
      return [c.line, { cell, rest: onlySeparators(withLevel(afterName(lines[c.line], c.name), null)).trimStart() }];
    }),
  );
}

/** The text as it is shown: class icons and links worked out, line by line. With `columns`, item levels and combat power line up. */
export function parseRoster(text: string, chars: Chars, bible: string, columns = false): RosterLine[] {
  const cells = columns ? columnsOf(text, chars) : null;
  return text.split("\n").map((raw, n) => {
    const typed = classByToken.get(squash(TOKEN.exec(raw)?.[1] ?? ""));
    const cell = cells?.get(n);
    const className = typed ?? charOf(raw, chars)?.className;
    const line = cell ? cell.rest && ` ${cell.rest}` : typed ? raw.replace(TOKEN, "") : raw;
    const parts: RosterLine["parts"] = cell ? [{ text: cell.cell, code: true }] : [];
    parts.push(...partsOf(line, bible));
    return { ...(className ? { className } : {}), parts };
  });
}

/** Links and combat power in a line. */
function partsOf(line: string, bible: string): RosterLine["parts"] {
    const parts: RosterLine["parts"] = [];
    let at = 0;
    const plain = (s: string) => {
      const m = POWER.exec(s);
      if (!m) return void (s && parts.push({ text: s }));
      if (m.index) parts.push({ text: s.slice(0, m.index) });
      parts.push({ text: whole(m[2] ?? ""), power: m[1].toLowerCase() as Role });
      plain(s.slice(m.index + m[0].length));
    };
    for (const m of line.matchAll(LINK)) {
      plain(line.slice(at, m.index));
      parts.push({ text: m[1], url: m[2] === "bible" ? bible : m[2] });
      at = m.index + m[0].length;
    }
    plain(line.slice(at));
    return parts;
}

export interface RosterRow {
  className: string;
  /** The name, and anything else on the line. */
  name: RosterLine["parts"];
  ilvl?: string;
  power?: Power;
}
/** A part of the roster below its heading: characters, or other text. */
export interface RosterBlock {
  title?: string;
  rows?: RosterRow[];
  text?: RosterLine["parts"][];
}

/** The text as tables of characters, one per section, with the other text around them. */
export function rosterTable(text: string, chars: Chars, bible: string): RosterBlock[] {
  const people = new Map(charactersIn(text, chars).map((c) => [c.line, c]));
  const titles = new Map(sectionsOf(text).map((s) => [s.line, s.title]));
  const blocks: RosterBlock[] = [];
  text.split("\n").forEach((raw, n) => {
    const title = titles.get(n);
    if (title) return void blocks.push({ title });
    let last = blocks.at(-1);
    const c = people.get(n);
    if (c) {
      if (!last || last.text) blocks.push((last = {}));
      const rest = onlySeparators(withPower(withLevel(afterName(raw, c.name), null), null)).trim();
      const power = c.power?.value ? { ...c.power, value: whole(c.power.value) } : undefined;
      (last.rows ??= []).push({ className: c.className, name: partsOf(c.name + (rest && ` ${rest}`), bible), ...(c.ilvl ? { ilvl: c.ilvl } : {}), ...(power ? { power } : {}) });
    } else if (raw.trim() || last?.text) {
      if (!last || last.rows) blocks.push((last = {}));
      (last.text ??= []).push(partsOf(raw, bible));
    }
  });
  for (const b of blocks) while (b.text?.length && !b.text.at(-1)!.length) b.text.pop();
  return blocks;
}

/** The text as a Discord message; `icon` gives the emoji of a class, or of combat power ("dps", "support"). Links go in <> so Discord doesn't add a preview below. */
export function discordText(text: string, chars: Chars, bible: string, icon: (name: string) => string, columns = false): string {
  return parseRoster(text, chars, bible, columns)
    .map((l) => (l.className ? icon(l.className) : "") + l.parts.map((p) => (p.url ? `[${p.text}](<${p.url}>)` : p.power ? icon(p.power) + p.text : p.code ? `\`${p.text}\`` : p.text)).join(""))
    .join("\n");
}

/** Combat power in the text: ":dps: 4500" or ":support: 4500". The word gives the icon and its colour. */
export interface Power {
  role: Role;
  /** Empty when only the icon was typed. */
  value: string;
}
const POWER = /:(dps|support):[ \t]*(\d+(?:[.,]\d+)*)?/i;
/** A name ends where a number, the combat power or a bracket starts. */
const NAME = /^(?:\[[^\]]+\]\([^)]*\)|.+?(?=\s*[-–—:|·]\s*\d|\s*:(?:dps|support):|\s*\(|\s+\d{4}\b|\s*[-–—|·:]*\s*$))/i;

const afterName = (line: string, name: string) => line.slice(fold(line).indexOf(fold(name), TOKEN.exec(line)?.[0].length ?? 0) + name.length);
const onlySeparators = (rest: string) => (/^[\s:-]+$/.test(rest) ? "" : rest);

function powerIn(rest: string): Power | undefined {
  const m = POWER.exec(rest);
  return m ? { role: m[1].toLowerCase() as Role, value: m[2] ?? "" } : undefined;
}

/** The item level in what follows a name: the number right after the dash, or else a 4-digit one. Never the combat power. */
function levelIn(rest: string): { from: number; to: number; value: string } | undefined {
  const s = rest.replace(POWER, (m) => " ".repeat(m.length));
  const m = /(?<=^\s*[-–—:|·]\s*)\d+([.,]\d+)?(?![\p{L}\d])/u.exec(s) ?? /\b\d{4}([.,]\d+)?\b/.exec(s);
  return m ? { from: m.index, to: m.index + m[0].length, value: m[0] } : undefined;
}

function withLevel(rest: string, level: string | number | null): string {
  const old = levelIn(rest);
  if (level === null) return old ? rest.slice(0, old.from).replace(/\s*[-–—:|·]\s*$/, "") + rest.slice(old.to) : rest;
  return old ? rest.slice(0, old.from) + level + rest.slice(old.to) : ` - ${level}${onlySeparators(rest)}`;
}

function withPower(rest: string, power: Power | null): string {
  const m = POWER.exec(rest);
  if (!power) return m ? rest.slice(0, m.index).trimEnd() + rest.slice(m.index + m[0].length) : rest;
  const text = `:${power.role}: ${power.value}`.trimEnd();
  if (m) return rest.slice(0, m.index) + text + rest.slice(m.index + m[0].length);
  const at = levelIn(rest)?.to ?? 0;
  return `${rest.slice(0, at)} ${text}${at ? rest.slice(at) : onlySeparators(rest)}`;
}

/** Combat power of a planner character, for the role typed on the line or else the one they play. */
export function powerOf(c: Chars[number], role?: Role): Power | undefined {
  const cp = combatPowerFor(role ? { ...c, role } : c);
  return cp && cp.score >= 1 ? { role: cp.support ? "support" : "dps", value: String(Math.floor(cp.score)) } : undefined;
}

/** What someone typed as a number: "4,512.3" and "4512,3" are both 4512.3. Null when it isn't one. */
export function readNumber(typed: string): number | null {
  const s = typed.trim().replace(/[, ](?=\d{3}(\D|$))/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) && Number(s) > 0 ? Number(s) : null;
}

export const characterLine = (c: Chars[number]) => c.name + withPower(withLevel("", c.ilvl ? Math.floor(c.ilvl) : null), powerOf(c) ?? null);

/** Combat power is shown without decimals. */
function whole(typed: string): string {
  const n = readNumber(typed);
  return n && n >= 1 ? String(Math.floor(n)) : typed;
}

/** Changes what follows the name on every line of these characters. */
const eachCharacter = (text: string, chars: Chars, change: (rest: string, c: Chars[number]) => string) =>
  text
    .split("\n")
    .map((line) => {
      const c = charOf(line, chars);
      if (!c) return line;
      const rest = afterName(line, c.name);
      return line.slice(0, line.length - rest.length) + change(rest, c);
    })
    .join("\n");

/** Raises item levels and combat power that went up in the planner. Never lowers one: you may have typed a newer one yourself. */
export function updateLevels(text: string, chars: Chars): string {
  return eachCharacter(text, chars, (rest, c) => {
    const level = levelIn(rest);
    const now = Math.floor(c.ilvl ?? 0);
    const next = level && now > Number(level.value.replace(",", ".")) ? withLevel(rest, now) : rest;
    const typed = powerIn(rest);
    const power = typed && powerOf(c, typed.role);
    return power && power.role === typed.role && Number(power.value) > (readNumber(typed.value) ?? 0) ? withPower(next, power) : next;
  });
}

/** Adds the combat power of planner characters that don't have it in the text yet. */
export const addPower = (text: string, chars: Chars) => eachCharacter(text, chars, (rest, c) => (powerIn(rest) ? rest : withPower(rest, powerOf(c) ?? null)));

/** For /sync: gives these characters exactly their item level and combat power, also where the line had none. Every other line stays as it is. */
export function setLevels(text: string, chars: Chars): string {
  return eachCharacter(text, chars, (rest, c) => {
    const next = c.ilvl ? withLevel(rest, Math.floor(c.ilvl)) : rest;
    const typed = powerIn(rest);
    const power = powerOf(c, typed?.role);
    return power ? withPower(next, power) : next;
  });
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
