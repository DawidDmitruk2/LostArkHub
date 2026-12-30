/**
 * The Discord bot: posts a player's roster (the text from Share roster) as a normal message with class icons, and keeps
 * it in place. It runs in the Worker: Discord calls /api/discord/interactions when someone uses it.
 *
 *   /roster       posts your roster in this channel. Discord shows buttons on a message to everyone, so Edit is only in
 *                 the private answer to the command, and in the message's right-click menu (Apps, Edit roster). It goes through a
 *                 webhook of the bot, so it shows your name and picture; without Manage Webhooks the bot posts it itself.
 *                 Used again in the same channel, it updates the message where it is.
 *   /editroster   a button per character that opens a form, and others for a new section or the whole text; saving changes the text on
 *                 the site and every posted roster
 *   /addcharacter pick a class (its icon, or typed with suggestions), then name, item level and combat power
 *   Phone view    in the menu of a posted roster, for anyone: phones put the columns of the table below each other, so this
 *                 privately shows it with one character per line
 *   /sync         reads item levels and combat power again, like opening the planner does, and puts the planner's
 *                 numbers in the roster; needs an account
 *
 * Without an account, /roster opens a text box to fill in. That text is kept like account data, for "guest:<discord id>",
 * and moves to the account once there is one. Saving an empty text removes the posted rosters (and a guest's text).
 *
 * Edits in Discord change the posted rosters right away. Edits on the site don't: they show up at the next command. Only
 * /sync looks up item levels and combat power. The class icons are emojis of the bot
 * itself, so no server needs them. Both the icons and the commands are set up by `setupBot`.
 *
 * Stored: dlink:<discord id> -> account, dlinks:<account> -> its discord ids, rosterposts:<account> -> posted messages,
 * dcode:<code> -> a Discord user waiting to connect their site account (15 minutes). In KV: bot:setup.
 */
import { CLASSES } from "../src/data/classes.ts";
import { canSwitchRole, loadPlanner, type PlannerState, type Role } from "../src/lib/planner.ts";
import { BOT_PERMISSIONS, MAX_TEXT, addSection, addToRoster, charactersIn, defaultRoster, editInRoster, discordText, emojiName, findClasses, loadRosterCard, powerOf, readNumber, rosterOf, rosterUrl, sectionsOf, rosterTable, setLevels, type RosterCharacter, type RosterLine } from "../src/lib/rosterText.ts";
import { onRequestGet as rosterLookup } from "../functions/api/roster.ts";
import { refreshFromRosters } from "../src/lib/rosterSync.ts";
import { configured, getSession, json, randomId, sameOrigin, type Env, type ReadyEnv } from "./api.ts";
import { underDailyLimit } from "./userDb.ts";

export interface BotEnv extends Env {
  /** Secret: the bot's token. */
  DISCORD_BOT_TOKEN?: string;
  /** The app's public key, to check that requests really come from Discord. */
  DISCORD_PUBLIC_KEY?: string;
  ASSETS?: { fetch(request: Request): Promise<Response> };
}
type ReadyBot = ReadyEnv & BotEnv & { DISCORD_BOT_TOKEN: string; DISCORD_CLIENT_ID: string };
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}
interface Deps {
  fetch?: typeof fetch;
  /** Stands in for /api/roster in tests. */
  lookup?: typeof fetch;
}

const API = "https://discord.com/api/v10";
const botReady = (env: BotEnv): env is ReadyBot => !!env.DISCORD_BOT_TOKEN && !!env.DISCORD_CLIENT_ID && configured(env);

function call(env: ReadyBot, method: string, path: string, body?: unknown, f: typeof fetch = fetch): Promise<Response> {
  return f(`${API}${path}`, {
    method,
    headers: { authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "content-type": "application/json", "user-agent": "DiscordBot (https://lostarkhub.bozy.workers.dev, 1)" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function read<T>(env: ReadyEnv, key: string): Promise<T | null> {
  try {
    return JSON.parse((await env.LAH_KV.get(key)) ?? "null") as T | null;
  } catch {
    return null;
  }
}

// ---- Set-up: commands and class icons ----

const EDIT_MENU = "Edit roster";
const PHONE_MENU = "Phone view";
const COMMANDS = [
  { name: "roster", type: 1, description: "Post your Lost Ark roster here", contexts: [0], integration_types: [0] },
  { name: "editroster", type: 1, description: "Edit your Lost Ark roster", contexts: [0], integration_types: [0] },
  {
    name: "addcharacter",
    type: 1,
    description: "Add a character to your roster",
    contexts: [0],
    integration_types: [0],
    options: [{ name: "class", type: 3, description: "Start typing a class, or leave it out to pick an icon", required: false, autocomplete: true }],
  },
  { name: "sync", type: 1, description: "Update your roster from your planner (needs a Lost Ark Hub account)", contexts: [0], integration_types: [0] },
  // In the right-click menu of a message.
  { name: EDIT_MENU, type: 3, contexts: [0], integration_types: [0] },
  { name: PHONE_MENU, type: 3, contexts: [0], integration_types: [0] },
];
/** Change this when COMMANDS changes. */
const COMMANDS_VERSION = 7;
/** The bot's emojis: one per class, the combat power icons (red for DPS, green for supports) and an empty one. */
const ICONS = [...CLASSES.map((c) => c.name), "cpdps", "cpsupport", "cpnone"];
/** Uploads per run: the free plan allows 50 outside requests per run. */
const ICONS_PER_RUN = 20;

interface Setup {
  commands?: number;
  /** Emoji id per name in ICONS. */
  emojis: Record<string, string>;
}
const readSetup = async (env: ReadyEnv): Promise<Setup> => (await read<Setup>(env, "bot:setup")) ?? { emojis: {} };
const setupDone = (s: Setup) => s.commands === COMMANDS_VERSION && ICONS.every((name) => s.emojis[name]);

async function toBase64(res: Response): Promise<string> {
  let s = "";
  for (const b of new Uint8Array(await res.arrayBuffer())) s += String.fromCharCode(b);
  return btoa(s);
}

/** Registers the commands and uploads icons that are missing. Stops when Discord says to slow down; the next run goes on. */
export async function setupBot(env: BotEnv, deps: Deps = {}): Promise<void> {
  if (!botReady(env) || !env.ASSETS) return;
  const setup = await readSetup(env);
  if (setupDone(setup)) return;
  const app = `/applications/${env.DISCORD_CLIENT_ID}`;
  if (setup.commands !== COMMANDS_VERSION) {
    const res = await call(env, "PUT", `${app}/commands`, COMMANDS, deps.fetch);
    if (res.ok) setup.commands = COMMANDS_VERSION;
    else console.error("Bot commands:", res.status, (await res.text()).slice(0, 300));
  }
  const list = await call(env, "GET", `${app}/emojis`, undefined, deps.fetch);
  if (list.ok) {
    const { items } = (await list.json()) as { items: { id: string; name: string }[] };
    const ids = new Map(items.map((e) => [e.name, e.id]));
    let left = ICONS_PER_RUN;
    for (const name of ICONS) {
      const emoji = emojiName(name);
      let id = ids.get(emoji);
      if (!id && left-- > 0) {
        const png = await env.ASSETS.fetch(new Request(`https://assets.local/classes/emoji/${emoji}.png`));
        if (!png.ok || !png.headers.get("content-type")?.includes("image/png")) continue;
        const res = await call(env, "POST", `${app}/emojis`, { name: emoji, image: `data:image/png;base64,${await toBase64(png)}` }, deps.fetch);
        if (!res.ok) {
          console.error("Bot icon:", emoji, res.status);
          break;
        }
        id = ((await res.json()) as { id: string }).id;
      }
      if (id) setup.emojis[name] = id;
    }
  }
  await env.LAH_KV.put("bot:setup", JSON.stringify(setup));
}

// ---- The roster as a message ----

interface Saved {
  data: Record<string, unknown>;
  updatedAt: string;
}
interface Post {
  channel: string;
  message: string;
  /** What it shows, so nothing is sent when that stays the same. */
  sent: string;
  /** "<id>/<token>" of the webhook it was posted with; without one, the bot posted it itself. */
  hook?: string;
  /** Set when the message is in a thread (webhooks belong to the channel above it). */
  thread?: true;
  /** It shows the table. Older messages, and those of the bot itself without Embed Links, are plain text. */
  card?: true;
}
const MAX_POSTS = 10;
const MAX_MESSAGE = 2000;

const plannerOf = (data: Record<string, unknown>): PlannerState | null => loadPlanner(data.planner);

const hasCharacters = (data: Record<string, unknown>) => !!plannerOf(data)?.characters.length;

/** The roster text as last edited, or a first version from the planner; null when there is nothing to show yet. */
function rosterText(data: Record<string, unknown>): string | null {
  const planner = plannerOf(data);
  return (planner?.characters.length ? rosterOf(data.rosterCard, planner) : loadRosterCard(data.rosterCard))?.text ?? null;
}

/** The roster as plain text, for where the table can't be shown. */
export function rosterMessage(data: Record<string, unknown>, emojis: Record<string, string>): string | null {
  const text = rosterText(data);
  if (text === null) return null;
  const planner = plannerOf(data);
  const small: Record<string, string> = { dps: "⚔️ ", support: "🛡️ " };
  // These pictures are mostly empty, to look smaller than a class icon and keep their distance: no space after them.
  const power = (c: string) => (emojis[`cp${c}`] ? `<:cp${c}:${emojis[`cp${c}`]}>` : small[c]);
  const show = (big: boolean, columns: boolean) =>
    discordText(
      text,
      planner?.characters ?? [],
      planner ? rosterUrl(planner) : "https://lostark.bible",
      (c) => (small[c] ? (big ? power(c) : small[c]) : emojis[c] ? `<:${emojiName(c)}:${emojis[c]}> ` : ""),
      columns,
    );
  // Icons take up part of the 2,000 characters a message can have. A long roster gets normal emojis for combat power
  // (those are short), and then no columns.
  const versions = [show(true, true), show(false, true), show(false, false)];
  const lines = (versions.find((v) => v.length <= MAX_MESSAGE) ?? versions[2]).split("\n");
  let cut = false;
  while (lines.join("\n").length > MAX_MESSAGE - 2) {
    lines.pop();
    cut = true;
  }
  return (lines.join("\n") + (cut ? "\n…" : "")).trim() || "*Empty roster*";
}

const EMPTY = "\u200b"; // Discord wants some text everywhere.
const MAX_FIELD = 1024;

/** The roster as a card with three columns, one table per section; null when it doesn't fit in one. */
export function rosterEmbed(data: Record<string, unknown>, emojis: Record<string, string>) {
  const planner = plannerOf(data);
  const blocks = rosterTable(rosterText(data) ?? "", planner?.characters ?? [], planner ? rosterUrl(planner) : "https://lostark.bible");
  const icon = (key: string, or = "") => (emojis[key] ? `<:${emojiName(key)}:${emojis[key]}>` : or);
  const show = (parts: RosterLine["parts"]) => parts.map((p) => (p.url ? `[${p.text}](${p.url})` : p.power ? `${icon(`cp${p.power}`)}${p.text}` : p.text)).join("");
  // A line with an icon is a bit taller than one without. With one on every line, the columns stay level.
  const none = icon("cpnone");
  let description = "";
  const fields: { name: string; value: string; inline: boolean }[] = [];
  /** Text over the whole width, in as many fields as it needs. */
  const addText = (value: string, title: string = EMPTY) => {
    let part = "";
    for (const line of value.split("\n")) {
      if (part && part.length + 1 + line.length > MAX_FIELD) {
        fields.push({ name: title, value: part, inline: false });
        [part, title] = ["", EMPTY];
      }
      part += (part && "\n") + line;
    }
    fields.push({ name: title, value: part.trim() ? part : EMPTY, inline: false });
  };
  let headed = false;
  const powers = blocks.some((b) => b.rows?.some((r) => r.power));
  for (const b of blocks) {
    let title = b.title?.slice(0, 256);
    if (!b.rows) {
      const value = (b.text ?? []).map(show).join("\n").trim();
      if (!title && !fields.length) description = value;
      else addText(value, title);
      continue;
    }
    let columns: string[][] = [[], [], []];
    const done = () => {
      const names = [title ?? (headed ? EMPTY : "Character"), headed ? EMPTY : "Item level", headed || !powers ? EMPTY : "Combat power"];
      columns.forEach((c, n) => fields.push({ name: names[n], value: c.join("\n"), inline: true }));
      columns = [[], [], []];
      title = undefined;
      headed = true;
    };
    for (const r of b.rows) {
      const cells = [`${icon(r.className)} ${show(r.name)}`.trim(), `${r.ilvl ?? ""}${none}` || EMPTY, (r.power ? icon(`cp${r.power.role}`) + r.power.value : none) || EMPTY];
      if (columns.some((c, n) => [...c, cells[n]].join("\n").length > MAX_FIELD)) done();
      columns.forEach((c, n) => c.push(cells[n]));
    }
    done();
    if (b.notes) addText(b.notes.map(show).join("\n"));
  }
  const size = description.length + fields.reduce((n, f) => n + f.name.length + f.value.length, 0);
  if (!size || size > 6000 || fields.length > 25 || fields.some((f) => !f.value || f.value.length > MAX_FIELD)) return null;
  return { color: 0xe0b75a, ...(description ? { description } : {}), fields };
}

interface Card {
  description?: string;
  fields?: { name: string; value: string; inline?: boolean }[];
}
const MAX_DESCRIPTION = 4096;

/** A posted table with one character per line, for phones: those show its columns below each other. Null when it isn't a table. */
export function phoneEmbeds(card: Card | undefined) {
  const fields = card?.fields ?? [];
  if (!fields.some((f) => f.inline)) return null;
  const clean = (s = "") => s.replace(/<:cpnone:\d+>|\u200b/g, "").trim();
  const lines = card?.description ? [card.description] : [];
  const heading = (name: string) => clean(name) && lines.push(`${lines.length ? "\n" : ""}**${clean(name)}**`);
  for (let n = 0; n < fields.length; n++) {
    const f = fields[n];
    if (!f.inline) {
      heading(f.name);
      if (clean(f.value)) lines.push(...f.value.split("\n"));
      continue;
    }
    if (f.name !== "Character") heading(f.name);
    const [names, levels, powers] = fields.slice(n, n + 3).map((c) => c.value.split("\n"));
    names.forEach((name, row) => lines.push([name, levels?.[row], powers?.[row]].map(clean).filter(Boolean).join(" · ")));
    n += 2;
  }
  const parts = [""];
  for (const line of lines) {
    if (parts.at(-1)!.length + 1 + line.length > MAX_DESCRIPTION) parts.push("");
    parts[parts.length - 1] += (parts.at(-1) && "\n") + line;
  }
  return parts.map((description) => ({ color: 0xe0b75a, description }));
}

interface Body {
  content: string;
  embeds?: unknown[];
  flags?: number;
  allowed_mentions: object;
  components: unknown[];
}

/** What a posted roster shows; null when there is no roster. */
function messageBody(data: Record<string, unknown>, emojis: Record<string, string>, card: boolean): Body | null {
  const content = rosterMessage(data, emojis);
  if (content === null) return null;
  const embed = card ? rosterEmbed(data, emojis) : null;
  return {
    content: embed ? "" : content,
    ...(card ? { embeds: embed ? [embed] : [] } : { flags: 4 }), // 4: no link previews. It would hide the card too.
    allowed_mentions: { parse: [] },
    components: [], // Rosters posted by an older version had an Edit button that everyone could see.
  };
}
const shows = (b: Body) => (b.embeds?.length ? JSON.stringify(b.embeds) : b.content);

/** Changes or deletes a posted roster where it is. */
function onPost(env: ReadyBot, p: Post, method: "PATCH" | "DELETE", body: unknown, deps: Deps): Promise<Response> {
  const path = p.hook ? `/webhooks/${p.hook}/messages/${p.message}?with_components=true${p.thread ? `&thread_id=${p.channel}` : ""}` : `/channels/${p.channel}/messages/${p.message}`;
  return call(env, method, path, body, deps.fetch);
}

const postsOf = async (env: ReadyEnv, sub: string) => (await read<Post[]>(env, `rosterposts:${sub}`)) ?? [];
const savePosts = (env: ReadyEnv, sub: string, posts: Post[]) =>
  posts.length ? env.LAH_KV.put(`rosterposts:${sub}`, JSON.stringify(posts.slice(-MAX_POSTS))) : env.LAH_KV.delete(`rosterposts:${sub}`);

/** Brings an account's posted rosters up to date with its saved data. */
export async function updatePosts(env: BotEnv, sub: string, data: Record<string, unknown>, deps: Deps = {}): Promise<void> {
  if (!botReady(env)) return;
  const posts = await postsOf(env, sub);
  if (!posts.length) return;
  const { emojis } = await readSetup(env);
  const kept: Post[] = [];
  let sent = false;
  for (const p of posts) {
    const body = messageBody(data, emojis, !!p.card);
    if (!body || p.sent === shows(body)) {
      kept.push(p);
      continue;
    }
    sent = true;
    const res = await onPost(env, p, "PATCH", body, deps);
    // 404: the message or its channel was deleted. Anything else is tried again at the next save.
    if (res.status !== 404) kept.push(res.ok ? { ...p, sent: shows(body) } : p);
    if (!res.ok && res.status !== 404) console.error("Roster post:", res.status);
  }
  if (sent) await savePosts(env, sub, kept);
}

/** Removes everything the bot keeps about an account, and its posted rosters. */
export async function forgetRosterPosts(env: BotEnv, sub: string, deps: Deps = {}): Promise<void> {
  if (!env.LAH_KV) return;
  const ready = env as ReadyEnv;
  if (botReady(env)) await removePosts(env, sub, deps);
  await env.LAH_KV.delete(`rosterposts:${sub}`);
  for (const id of (await read<string[]>(ready, `dlinks:${sub}`)) ?? []) if ((await env.LAH_KV.get(`dlink:${id}`)) === sub) await env.LAH_KV.delete(`dlink:${id}`);
  await env.LAH_KV.delete(`dlinks:${sub}`);
}

// ---- Requests from Discord ----

interface Interaction {
  type: number;
  token: string;
  channel_id?: string;
  guild_id?: string;
  channel?: { type: number; parent_id?: string | null };
  app_permissions?: string;
  member?: { user: DiscordUser; nick?: string | null; avatar?: string | null };
  user?: DiscordUser;
  message?: { id: string; channel_id: string; flags?: number };
  data?: { name?: string; target_id?: string; resolved?: { messages?: Record<string, { embeds?: Card[] }> }; custom_id?: string; options?: { name: string; value?: string; focused?: boolean }[]; components?: { component?: { custom_id?: string; value?: string; values?: string[] } }[] };
}
interface DiscordUser {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
}

const hex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (b) => parseInt(b, 16));

async function fromDiscord(req: Request, body: string, publicKey: string): Promise<boolean> {
  const signature = req.headers.get("x-signature-ed25519") ?? "";
  const timestamp = req.headers.get("x-signature-timestamp") ?? "";
  if (!/^[0-9a-f]{128}$/i.test(signature) || !timestamp) return false;
  try {
    const key = await crypto.subtle.importKey("raw", hex(publicKey), { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, hex(signature), new TextEncoder().encode(timestamp + body));
  } catch {
    return false;
  }
}

const reply = (type: number, data?: unknown) => json(data === undefined ? { type } : { type, data });
/** A message only the person who used the bot sees. */
const whisper = (content: string) => reply(4, { content, flags: 64 });

/** What someone without a roster on the site starts from. */
const EXAMPLE = "My roster\n\n-----MAIN-----\n:bard: Character - 1750 :support: 1500\n\n-----Gold earners-----\n:breaker: Character - 1730 :dps: 3000\n:reaper: Character - 1700 :dps: 2500";

/** Part of the id of a form, different when its contents are: Discord can bring back what was in a closed form with the same id. */
const version = (text: string) => [...text].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7).toString(36);

/** The text box. `then` is what saving does: "save" changes the posted rosters, "post" also posts one here. */
const editor = (text: string, then: "save" | "post", planner: boolean) =>
  reply(9, {
    custom_id: `${then}:${version(text)}`,
    title: then === "post" ? "Write your roster" : "Edit your roster",
    components: [
      {
        type: 18,
        label: "Roster",
        description: planner ? "/sync updates the numbers. For the icon of others: :bard: Name - 1710 :support: 1500" : "Start a line with the class for its icon, like :bard: Name - 1710 :support: 1500",
        component: { type: 4, custom_id: "text", style: 2, value: text, max_length: MAX_TEXT, required: false },
      },
    ],
  });

/** Lets a message hold more than 5 rows of buttons (40 parts in total). Its text is then a part too, and it stays on for edits. */
const COMPONENTS_V2 = 1 << 15;
const textPart = (content: string) => ({ type: 10, content });

/** Every class as a button with its icon, in the game's order. */
function classGrid(emojis: Record<string, string>): Response {
  const buttons = CLASSES.map(({ name }) => ({
    type: 2,
    style: 2,
    custom_id: `add:${name}`,
    ...(emojis[name] ? { emoji: { id: emojis[name], name: emojiName(name) } } : { label: name }),
  }));
  const rows = Array.from({ length: Math.ceil(buttons.length / 5) }, (_, n) => ({ type: 1, components: buttons.slice(n * 5, n * 5 + 5) }));
  return reply(4, { flags: 64 | COMPONENTS_V2, components: [textPart("**Pick a class**"), ...rows] });
}

/** The fields for one character: an empty form to add one, or `c` to edit. The role is only asked for classes that have both. */
function characterBox(className: string, text: string, c?: RosterCharacter): Response {
  const sections = sectionsOf(text);
  const last = sections.length - 1;
  const here = c ? sections.filter((s) => s.line < c.line).length - 1 : last;
  const input = (label: string, id: string, max_length: number, placeholder: string | undefined, value: string | undefined, required = false) => ({
    type: 18,
    label,
    component: { type: 4, custom_id: id, style: 1, max_length, required, ...(placeholder ? { placeholder } : {}), ...(value ? { value } : {}) },
  });
  const select = (label: string, id: string, options: { label: string; value: string; default?: boolean; emoji?: { name: string } }[]) => ({ type: 18, label, component: { type: 3, custom_id: id, options } });
  const role: Role = c?.power?.role ?? "support";
  const titled = (s: { title: string }, n: number) => ({ label: s.title.slice(0, 90), value: String(n) });
  return reply(9, {
    custom_id: c ? `char:${c.line}.${version(JSON.stringify(c))}:${c.name}`.slice(0, 100) : `add:${className}`,
    title: c ? `Edit character: ${className}` : `Add character: ${className}`,
    components: [
      input("Name", "name", MAX_NAME, undefined, c?.name, true),
      input("Item level (optional)", "ilvl", 7, "1710", c?.ilvl?.slice(0, 7)),
      input("Combat power (optional)", "power", 10, "4500", c?.power?.value.slice(0, 10)),
      ...(canSwitchRole(className) ? [select("Role", "role", (["support", "dps"] as const).map((r) => ({ label: r === "dps" ? "DPS" : "Support", value: r, default: r === role })))] : []),
      ...(c
        ? [
            // Deleting is in here because a form can't have more than 5 fields.
            select("Move or delete", "section", [
              { label: here < 0 ? "Keep it where it is" : `Keep it in ${sections[here].title}`.slice(0, 100), value: "keep", default: true },
              ...sections.map((s, n) => ({ ...titled(s, n), label: `Move to ${titled(s, n).label}` })).filter((_, n) => n !== here).slice(0, 23),
              { label: "Delete character", value: "remove", emoji: { name: "🗑️" } },
            ]),
          ]
        : last > 0
          ? [select("Section", "section", sections.map((s, n) => ({ ...titled(s, n), default: n === last })).slice(-25))]
          : []),
    ],
  });
}
const MAX_NAME = 200;
/** As many as fit in one message (40 parts), next to its text and the last row. */
const MAX_BUTTONS = 28;

/** A button per character, one to add someone and one for the whole text. */
function characterList(data: Record<string, unknown>, emojis: Record<string, string>, note = "") {
  const all = charactersIn(rosterText(data) ?? "", plannerOf(data)?.characters ?? []).filter((c) => c.name.length <= MAX_NAME);
  const buttons = all.slice(0, MAX_BUTTONS).map((c) => ({
    type: 2,
    style: 2,
    custom_id: `char:${c.line}:${c.name}`.slice(0, 100),
    label: c.name.replace(/^\[([^\]]+)\].*$/, "$1").slice(0, 80),
    ...(emojis[c.className] ? { emoji: { id: emojis[c.className], name: emojiName(c.className) } } : {}),
  }));
  const rows = Array.from({ length: Math.ceil(buttons.length / 5) }, (_, n) => ({ type: 1, components: buttons.slice(n * 5, n * 5 + 5) }));
  const more = all.length > MAX_BUTTONS ? `\nOnly the first ${MAX_BUTTONS} fit here. Use Edit as text for the others.` : "";
  const last = [
    { type: 2, style: 1, label: "Add character", custom_id: "new" },
    { type: 2, style: 2, label: "Add section", custom_id: "section" },
    { type: 2, style: 2, label: "Edit as text", custom_id: "text" },
    ...(hasCharacters(data) ? [{ type: 2, style: 2, label: "Start over", custom_id: "fresh" }] : []),
  ];
  return { flags: 64 | COMPONENTS_V2, components: [textPart(`${note ? `${note}\n` : ""}**Pick a character to edit**${more}`), ...rows, { type: 1, components: last }], allowed_mentions: { parse: [] } };
}

/**
 * Reads item levels and combat power from lostark.bible like the planner does when it opens, puts them in the planner and the roster text,
 * and says what changed. Only characters that are in the planner and were found change in the text.
 */
async function syncLevels(env: ReadyBot, sub: string, saved: Saved, origin: string, deps: Deps): Promise<string> {
  const changes: ((s: PlannerState) => PlannerState)[] = [];
  const lookup = deps.lookup ?? (((path: string) => rosterLookup({ request: new Request(origin + path) })) as unknown as typeof fetch);
  await refreshFromRosters(plannerOf(saved.data)!, (fn) => void changes.push(fn), lookup);
  const note = changes.length ? "" : "\nI couldn't reach lostark.bible, so these are the numbers from your planner.";
  // The lookups take a moment: use what's saved now, not what was saved before them.
  const now = (await read<Saved>(env, `data:${sub}`)) ?? saved;
  const before = plannerOf(now.data);
  if (!before) return "Your planner is empty.";
  const planner = changes.reduce((s, fn) => fn(s), before);
  const level = (n?: number) => Math.floor(n ?? 0);
  const changed = planner.characters.flatMap((c) => {
    const old = before.characters.find((b) => b.id === c.id);
    const [was, is] = [old && powerOf(old)?.value, powerOf(c)?.value];
    const parts = [
      ...(level(old?.ilvl) === level(c.ilvl) ? [] : [`${old?.ilvl ? level(old.ilvl) : "?"} → ${level(c.ilvl)}`]),
      ...(!is || was === is ? [] : [`combat power ${was ?? "?"} → ${is}`]),
    ];
    return parts.length ? [`${c.name}: ${parts.join(", ")}`] : [];
  });
  const data: Record<string, unknown> = { ...now.data, planner };
  const old = rosterText(data) ?? "";
  const synced = setLevels(old, planner.characters);
  // No room for new numbers: only change those that are there.
  const text = synced.length > MAX_TEXT ? setLevels(old, planner.characters, false) : synced;
  const newText = text !== old;
  if (newText) data.rosterCard = { text: text.slice(0, MAX_TEXT), editedAt: Date.now() };
  if (planner !== before || newText) await env.LAH_KV.put(`data:${sub}`, JSON.stringify({ data, updatedAt: new Date().toISOString() } satisfies Saved));
  await updatePosts(env, sub, data, deps);
  if (changed.length) return `Updated:\n${changed.join("\n")}`.slice(0, MAX_MESSAGE);
  return (newText ? "Updated the numbers in your roster." : "Everything is up to date.") + note;
}

/** A link that connects this Discord user to the account they sign in to. */
async function connectUrl(env: ReadyBot, user: DiscordUser, origin: string): Promise<string> {
  const code = randomId().slice(0, 24);
  await env.LAH_KV.put(`dcode:${code}`, JSON.stringify({ id: user.id, name: user.global_name || user.username }), { expirationTtl: 900 });
  return `${origin}/planner?discord=${code}`;
}

export async function handleInteraction(req: Request, env: BotEnv, ctx: Ctx, deps: Deps = {}): Promise<Response> {
  if (!botReady(env) || !env.DISCORD_PUBLIC_KEY) return json({ error: "The bot isn't set up on this server" }, 503);
  const body = await req.text();
  if (!(await fromDiscord(req, body, env.DISCORD_PUBLIC_KEY))) return json({ error: "Bad signature" }, 401);
  const i = JSON.parse(body) as Interaction;
  if (i.type === 1) {
    ctx.waitUntil(setupBot(env, deps));
    return reply(1);
  }
  const user = i.member?.user ?? i.user;
  if (!user) return whisper("Something went wrong. Please try again.");
  try {
    return await answer(i, user, new URL(req.url).origin, env, ctx, deps);
  } catch (err) {
    console.error("Bot:", err instanceof Error ? err.message : err);
    return whisper("The site is busy. Please try again later.");
  }
}

async function answer(i: Interaction, user: DiscordUser, origin: string, env: ReadyBot, ctx: Ctx, deps: Deps): Promise<Response> {
  const again = i.type === 3 && i.data?.custom_id === "again";
  /** The class buttons of /addcharacter, and the box they open. */
  const adding = !!i.data?.custom_id?.startsWith("add:");
  /** The buttons of the character list, and the form they open. Only the owner of the list sees them. */
  const picked = /^char:(\d+)(?:\.\w+)?:(.*)$/s.exec(i.data?.custom_id ?? "");
  const own = adding || !!picked || ["new", "section", "text", "fresh", "fresh!", "list"].includes(i.data?.custom_id ?? "");
  if (i.type === 3 && !again && !own && i.data?.custom_id !== `edit:${user.id}`) return whisper("Only the owner can edit this roster. Post your own with /roster.");

  if (i.type === 4) return reply(8, { choices: findClasses(String(i.data?.options?.find((o) => o.focused)?.value ?? "")).slice(0, 25).map((name) => ({ name, value: name })) });

  // Made from the message itself, so it works for everyone's roster.
  if (i.type === 2 && i.data?.name === PHONE_MENU) {
    const embeds = phoneEmbeds(i.data.resolved?.messages?.[i.data.target_id ?? ""]?.embeds?.[0]);
    return embeds ? reply(4, { embeds, flags: 64, allowed_mentions: { parse: [] } }) : whisper("This only works on a roster posted with /roster.");
  }

  const { sub, saved } = await whose(env, user);
  const text = rosterText(saved.data);
  const setup = await readSetup(env);
  if (!setupDone(setup)) ctx.waitUntil(setupBot(env, deps));
  /** The message this came from is the character list or the class icons. */
  const fromParts = !!((i.message?.flags ?? 0) & COMPONENTS_V2);
  if (i.data?.name === "sync") return startSync();
  if (i.data?.name === "addcharacter" || adding || i.data?.custom_id === "new") return addCharacter();
  if (i.data?.custom_id === "list") return reply(7, characterList(saved.data, setup.emojis));
  if (i.data?.custom_id === "fresh") {
    const buttons = [
      { type: 2, style: 4, label: "Replace it", custom_id: "fresh!" },
      { type: 2, style: 2, label: "Keep mine", custom_id: "list" },
    ];
    return reply(7, { flags: COMPONENTS_V2, components: [textPart("Replace your roster text with a new one from your planner?"), { type: 1, components: buttons }] });
  }
  if (i.data?.custom_id === "fresh!") {
    const planner = plannerOf(saved.data);
    return planner?.characters.length ? store(defaultRoster(planner).text, "Started over.", true) : whisper("Your planner is empty.");
  }
  if (i.data?.custom_id === "section") return newSection();
  if (picked) return editCharacter(Number(picked[1]), picked[2]);
  const hasPlanner = hasCharacters(saved.data);
  if (i.type === 2 && i.data?.name === EDIT_MENU && !(await postsOf(env, sub)).some((p) => p.message === i.data?.target_id)) return whisper("This isn't your roster. Post your own with /roster.");
  if (i.type === 2 && text === null) return editor(EXAMPLE, "post", false);
  if (i.type === 3 && (i.data?.custom_id === "text" || text === null)) return editor(text ?? EXAMPLE, "save", hasPlanner);
  if ((i.type === 3 && !again) || (i.type === 2 && i.data?.name !== "roster")) return reply(4, characterList(saved.data, setup.emojis));

  if (i.type === 5) {
    const next = i.data?.components?.[0]?.component?.value?.slice(0, MAX_TEXT);
    if (typeof next !== "string") return whisper("Something went wrong. Please try again.");
    const post = !!i.data?.custom_id?.startsWith("post");
    /** Opened from the bot's private answer, not from a posted roster. */
    const isPrivate = !!((i.message?.flags ?? 0) & 64);
    if (!next.trim()) {
      if (post) return whisper("Nothing to post: the text was empty.");
      ctx.waitUntil(removePosts(env, sub, deps));
      if (sub.startsWith("guest:")) await env.LAH_KV.delete(`data:${sub}`);
      if (fromParts) return reply(7, { flags: COMPONENTS_V2, components: [textPart("Your posted rosters are removed.")] });
      return i.message && !isPrivate ? reply(6) : whisper("Your posted rosters are removed.");
    }
    if (!(await underDailyLimit(env, "save", sub))) return whisper("Too many changes today. Please try again tomorrow.");
    const data = { ...saved.data, rosterCard: { text: next, editedAt: Date.now() } };
    await env.LAH_KV.put(`data:${sub}`, JSON.stringify({ data, updatedAt: new Date().toISOString() } satisfies Saved));
    if (post) return startPost(data);
    const note = await publish(data, "Saved.");
    if (fromParts) return reply(7, characterList(data, setup.emojis, note));
    if (isPrivate) return reply(7, { content: note });
    return whisper(note);
  }

  // /roster, or "Post it again" from its answer
  if (i.type !== 2 && !again) return whisper("Something went wrong. Please try again.");
  if (!(await underDailyLimit(env, "save", sub))) return whisper("Too many changes today. Please try again tomorrow.");
  // What gets posted is also what's saved, so every server shows and edits the same text.
  const data = { ...saved.data };
  if (loadRosterCard(data.rosterCard)?.text !== text) {
    data.rosterCard = { text: text!, editedAt: Date.now() };
    await env.LAH_KV.put(`data:${sub}`, JSON.stringify({ data, updatedAt: new Date().toISOString() } satisfies Saved));
  }
  return startPost(data);

  async function addCharacter(): Promise<Response> {
    if (i.type !== 5) {
      const typed = i.type === 3 ? i.data?.custom_id?.slice(4) : i.data?.options?.find((o) => o.name === "class")?.value;
      const className = typed && CLASSES.find((c) => emojiName(c.name) === emojiName(typed))?.name;
      return className ? characterBox(className, text ?? "") : classGrid(setup.emojis);
    }
    const className = i.data!.custom_id!.slice(4);
    if (!CLASSES.some((c) => c.name === className)) return whisper("Something went wrong. Please try again.");
    const form = readForm(className);
    if (typeof form === "string") return whisper(form);
    const known = plannerOf(saved.data)?.characters.find((c) => c.name.toLowerCase() === form.name.toLowerCase() && (!c.className || c.className === className));
    const ilvl = form.ilvl ? Number(form.ilvl) : known?.ilvl;
    const power = form.power ?? (known && powerOf(known));
    const next = addToRoster(text ?? "", { name: form.name, className, ilvl, power }, /^\d+$/.test(form.section ?? "") ? Number(form.section) : undefined);
    return store(next, `Saved **${form.name}**.`, false);
  }

  async function editCharacter(line: number, name: string): Promise<Response> {
    const all = charactersIn(text ?? "", plannerOf(saved.data)?.characters ?? []);
    // The text may have changed since the list was made. The name can be cut off in the id.
    const same = all.filter((c) => c.name === name || (name.length > 80 && c.name.startsWith(name)));
    const c = same.find((x) => x.line === line) ?? same[0];
    if (!c) return whisper("This character isn't in your roster anymore. Use /editroster again.");
    if (i.type !== 5) return characterBox(c.className, text!, c);
    const form = readForm(c.className);
    if (typeof form === "string") return whisper(form);
    const { section } = form;
    const next = editInRoster(text!, c, { name: form.name, ilvl: form.ilvl, power: form.power }, section === "remove" ? "remove" : /^\d+$/.test(section ?? "") ? Number(section) : undefined);
    return store(next, section === "remove" ? `Deleted **${c.name}**.` : `Saved **${form.name}**.`, true);
  }

  async function newSection(): Promise<Response> {
    const now = text ?? "";
    if (i.type !== 5) {
      const sections = sectionsOf(now).slice(0, 23);
      const places = [
        { label: "Below the others", value: "last", default: true },
        ...sections.slice(0, -1).map((s, n) => ({ label: `After ${s.title}`.slice(0, 100), value: String(n) })),
        { label: "Above the others", value: "-1" },
      ];
      return reply(9, {
        custom_id: "section",
        title: "Add a section",
        components: [
          { type: 18, label: "Name", component: { type: 4, custom_id: "title", style: 1, max_length: 40, required: true, placeholder: "Bench" } },
          ...(sections.length ? [{ type: 18, label: "Place", component: { type: 3, custom_id: "place", options: places } }] : []),
        ],
      });
    }
    const field = (id: string) => i.data?.components?.find((c) => c.component?.custom_id === id)?.component;
    // Dashes make it a heading, so they can't be part of its name.
    const title = (field("title")?.value ?? "").replace(/^[-\s]+|[-\s]+$/g, "");
    if (!title) return whisper("Give the section a name.");
    const place = field("place")?.values?.[0];
    return store(addSection(now, title, place && place !== "last" ? Number(place) : undefined), `Added the section **${title}**. To move someone there, click them and use Move or delete.`, true);
  }

  /** What was filled in for a character, or what is wrong with it. */
  function readForm(className: string) {
    const field = (id: string) => i.data?.components?.find((c) => c.component?.custom_id === id)?.component;
    const name = field("name")?.value?.trim() ?? "";
    const ilvl = field("ilvl")?.value?.trim().replace(",", ".") ?? "";
    const cp = field("power")?.value?.trim() ?? "";
    if (!name) return "Something went wrong. Please try again.";
    if (ilvl && !/^[1-9]\d{0,3}(\.\d+)?$/.test(ilvl)) return `"${ilvl}" isn't an item level. Use a number like 1710.`;
    const score = cp ? readNumber(cp) : null;
    if (cp && !score) return `"${cp}" isn't a combat power. Use a number like 4500.`;
    const role: Role = canSwitchRole(className) && field("role")?.values?.[0] !== "dps" ? "support" : "dps";
    return { name, ilvl, section: field("section")?.values?.[0], ...(score ? { power: { role, value: String(score) } } : {}) };
  }

  /** After an edit in Discord: shows it in the posted rosters. */
  async function publish(data: Record<string, unknown>, note: string): Promise<string> {
    if (!(await postsOf(env, sub)).length) return `${note} Type /roster to post your roster.`;
    ctx.waitUntil(updatePosts(env, sub, data, deps));
    return note;
  }

  /** Saves the text and answers in the message it came from: with the list again, or just a line. */
  async function store(next: string, note: string, list: boolean): Promise<Response> {
    if (next.length > MAX_TEXT) return whisper("Your roster is full: a Discord message can't be longer.");
    if (!(await underDailyLimit(env, "save", sub))) return whisper("Too many changes today. Please try again tomorrow.");
    const data = { ...saved.data, rosterCard: { text: next, editedAt: Date.now() } };
    await env.LAH_KV.put(`data:${sub}`, JSON.stringify({ data, updatedAt: new Date().toISOString() } satisfies Saved));
    const done = await publish(data, note);
    const allowed_mentions = { parse: [] };
    if (!i.message) return reply(4, { content: done, flags: 64, allowed_mentions });
    return reply(7, list ? characterList(data, setup.emojis, done) : { flags: COMPONENTS_V2, components: [textPart(done)], allowed_mentions });
  }

  async function startSync(): Promise<Response> {
    if (sub.startsWith("guest:")) {
      const url = await connectUrl(env, user, origin);
      return reply(4, { content: "/sync needs a Lost Ark Hub account: it reads the characters in your planner there. Sign in, add them, then try again.", flags: 64, components: [{ type: 1, components: [linkButton("Open the planner", url)] }] });
    }
    if (!hasCharacters(saved.data) && text !== null) {
      ctx.waitUntil(updatePosts(env, sub, saved.data, deps));
      return whisper("Your posted roster now shows your latest text. Your planner is empty, so no numbers were changed.");
    }
    if (!hasCharacters(saved.data)) return reply(4, { content: "Your planner is empty. Add your characters there, then try again.", flags: 64, components: [{ type: 1, components: [linkButton("Open the planner", `${origin}/planner`)] }] });
    if (!(await underDailyLimit(env, "save", sub))) return whisper("Too many changes today. Please try again tomorrow.");
    ctx.waitUntil(
      syncLevels(env, sub, saved, origin, deps)
        .catch((err) => {
          console.error("Bot sync:", err instanceof Error ? err.message : err);
          return "Something went wrong. Please try again.";
        })
        .then((content) => answerLater(env, i, { content, allowed_mentions: { parse: [] } }, deps)),
    );
    return reply(5, { flags: 64 });
  }

  function startPost(data: Record<string, unknown>): Response {
    if (!i.channel_id) return whisper("Something went wrong. Please try again.");
    if (!can(i, VIEW_CHANNEL)) return whisper("I can't see this channel, so I couldn't update your roster later. Ask a server admin to give me View Channel here.");
    ctx.waitUntil(
      postRoster(env, sub, i, user, (card) => messageBody(data, setup.emojis, card)!, again, origin, deps).catch((err) => {
        console.error("Roster post:", err instanceof Error ? err.message : err);
        return answerLater(env, i, { content: "Something went wrong. Please try again." }, deps);
      }),
    );
    // "Thinking…", only for the person who asked; `postRoster` turns it into an answer.
    return again ? reply(6) : reply(5, { flags: 64 });
  }
}

/** The account a Discord user is connected to, or else their guest text. */
async function whose(env: ReadyBot, user: DiscordUser): Promise<{ sub: string; saved: Saved }> {
  const account = (await env.LAH_KV.get(`dlink:${user.id}`)) ?? `discord:${user.id}`;
  const guest = `guest:${user.id}`;
  const saved = await read<Saved>(env, `data:${account}`);
  if (!saved?.data) return { sub: guest, saved: (await read<Saved>(env, `data:${guest}`)) ?? { data: {}, updatedAt: "" } };
  return { sub: account, saved: await takeOverGuest(env, account, user.id, saved) };
}

/** Moves what someone wrote in Discord before they had an account to that account. The newest roster text wins. */
async function takeOverGuest(env: ReadyEnv, account: string, discordId: string, saved: Saved): Promise<Saved> {
  const guest = `guest:${discordId}`;
  const text = await read<Saved>(env, `data:${guest}`);
  if (!text?.data) return saved;
  const card = loadRosterCard(text.data.rosterCard);
  let out = saved;
  if (card && (card.editedAt ?? 0) > (loadRosterCard(saved.data.rosterCard)?.editedAt ?? 0)) {
    out = { ...saved, data: { ...saved.data, rosterCard: card } };
    await env.LAH_KV.put(`data:${account}`, JSON.stringify(out));
  }
  await savePosts(env, account, [...(await postsOf(env, account)), ...(await postsOf(env, guest))]);
  await savePosts(env, guest, []);
  await env.LAH_KV.delete(`data:${guest}`);
  return out;
}

/** The same for every Discord user of an account: after signing in, connecting, or its first save. Returns its data. */
export async function takeOverGuests(env: ReadyEnv, account: string): Promise<Record<string, unknown> | null> {
  let saved = await read<Saved>(env, `data:${account}`);
  if (!saved?.data) return null;
  const ids = [...(account.startsWith("discord:") ? [account.slice(8)] : []), ...((await read<string[]>(env, `dlinks:${account}`)) ?? [])];
  for (const id of ids) saved = await takeOverGuest(env, account, id, saved);
  return saved.data;
}

async function removePosts(env: ReadyBot, sub: string, deps: Deps): Promise<void> {
  for (const p of await postsOf(env, sub)) await onPost(env, p, "DELETE", undefined, deps).catch(() => undefined);
  await savePosts(env, sub, []);
}

const VIEW_CHANNEL = 1n << 10n;
const MANAGE_WEBHOOKS = 1n << 29n;
const EMBED_LINKS = 1n << 14n;
const ADMINISTRATOR = 1n << 3n;
const can = (i: Interaction, permission: bigint) => !i.app_permissions || (BigInt(i.app_permissions) & (permission | ADMINISTRATOR)) !== 0n;

const inviteUrl = (env: ReadyBot) => `https://discord.com/oauth2/authorize?client_id=${env.DISCORD_CLIENT_ID}&scope=bot+applications.commands&permissions=${BOT_PERMISSIONS}`;
const linkButton = (label: string, url: string) => ({ type: 2, style: 5, label, url });

const editButton = (user: DiscordUser) => ({ type: 2, style: 1, label: "Edit", custom_id: `edit:${user.id}` });

/** Fills in the "thinking" answer. */
const answerLater = (env: ReadyBot, i: Interaction, body: unknown, deps: Deps) => call(env, "PATCH", `/webhooks/${env.DISCORD_CLIENT_ID}/${i.token}/messages/@original`, body, deps.fetch);

/** Name and picture as they look in that server. */
function lookOf(i: Interaction, user: DiscordUser): { username: string; avatar_url: string } {
  const cdn = "https://cdn.discordapp.com";
  const avatar = i.member?.avatar
    ? `${cdn}/guilds/${i.guild_id}/users/${user.id}/avatars/${i.member.avatar}.png?size=128`
    : user.avatar
      ? `${cdn}/avatars/${user.id}/${user.avatar}.png?size=128`
      : `${cdn}/embed/avatars/${(BigInt(user.id) >> 22n) % 6n}.png`;
  return { username: (i.member?.nick || user.global_name || user.username).slice(0, 80), avatar_url: avatar };
}

/** The bot's own webhook in a channel ("<id>/<token>"), made if there is none; null when that isn't possible. */
async function webhookIn(env: ReadyBot, channel: string, deps: Deps): Promise<string | null> {
  const list = await call(env, "GET", `/channels/${channel}/webhooks`, undefined, deps.fetch);
  if (!list.ok) return null;
  const hooks = (await list.json()) as { id: string; token?: string; application_id?: string | null }[];
  let hook = hooks.find((h) => h.application_id === env.DISCORD_CLIENT_ID && h.token);
  if (!hook) {
    const made = await call(env, "POST", `/channels/${channel}/webhooks`, { name: "Lost Ark Hub rosters" }, deps.fetch);
    if (!made.ok) return null;
    hook = (await made.json()) as { id: string; token: string };
  }
  return `${hook.id}/${hook.token}`;
}

/** Posts a roster under the user's name when possible, otherwise as the bot. Null when neither is allowed. */
async function createPost(env: ReadyBot, i: Interaction, user: DiscordUser, bodyFor: (card: boolean) => Body, deps: Deps): Promise<Post | null> {
  const channel = i.channel_id!;
  const body = bodyFor(true);
  const thread = [10, 11, 12].includes(i.channel?.type ?? 0);
  const home = thread ? i.channel?.parent_id : channel;
  const hook = home && can(i, MANAGE_WEBHOOKS) ? await webhookIn(env, home, deps) : null;
  if (hook) {
    const res = await call(env, "POST", `/webhooks/${hook}?wait=true&with_components=true${thread ? `&thread_id=${channel}` : ""}`, { ...body, ...lookOf(i, user) }, deps.fetch);
    if (res.ok) {
      const answer = await res.text();
      const made = JSON.parse(answer) as { id: string };
      const post: Post = { channel, message: made.id, sent: shows(body), hook, card: true, ...(thread ? { thread } : {}) };
      // If Discord dropped the class icons from it, the bot's own message is the better one.
      if (!shows(body).includes("<:") || answer.includes("<:")) return post;
      console.error("Roster post: no class icons through the webhook");
      await onPost(env, post, "DELETE", undefined, deps);
    } else console.error("Roster webhook:", res.status, (await res.text()).slice(0, 300));
  }
  const card = can(i, EMBED_LINKS);
  const own = bodyFor(card);
  const res = await call(env, "POST", `/channels/${channel}/messages`, own, deps.fetch);
  return res.ok ? { channel, message: ((await res.json()) as { id: string }).id, sent: shows(own), ...(card ? { card } : {}) } : null;
}

async function postRoster(env: ReadyBot, sub: string, i: Interaction, user: DiscordUser, bodyFor: (card: boolean) => Body, again: boolean, origin: string, deps: Deps): Promise<void> {
  const channel = i.channel_id!;
  const posts = await postsOf(env, sub);
  const old = posts.find((p) => p.channel === channel);
  const others = posts.filter((p) => p.channel !== channel);
  // One the bot posted itself is replaced once it can be posted under the user's name.
  // So is a plain one that can be a table now: Discord doesn't let an old message change that much.
  if (old && !again && (old.hook || !can(i, MANAGE_WEBHOOKS)) && (old.card || !(can(i, MANAGE_WEBHOOKS) || can(i, EMBED_LINKS)))) {
    const body = bodyFor(!!old.card);
    const res = await onPost(env, old, "PATCH", body, deps);
    if (res.ok) {
      await savePosts(env, sub, [...others, { ...old, sent: shows(body) }]);
      const show = linkButton("Show it", `https://discord.com/channels/${i.guild_id}/${channel}/${old.message}`);
      await answerLater(env, i, { content: "Your roster is already in this channel. It shows your latest text.", components: [{ type: 1, components: [editButton(user), show, { type: 2, style: 2, label: "Post it again", custom_id: "again" }] }] }, deps);
      return;
    }
  }
  const post = await createPost(env, i, user, bodyFor, deps);
  if (!post) return void (await answerLater(env, i, { content: "I'm not allowed to post here. Ask a server admin to give me Send Messages in this channel." }, deps));
  if (old) await onPost(env, old, "DELETE", undefined, deps);
  await savePosts(env, sub, [...others, post]);
  let note = "Posted. Only you see this message. To change your roster later, right-click it (hold it on a phone), then Apps, Edit roster. Or type /editroster. On a phone, Phone view in the same menu shows any roster with one character per line.";
  if (!sub.startsWith("guest:")) note += " /sync updates the item levels and combat power.";
  const buttons: unknown[] = [editButton(user)];
  if (sub.startsWith("guest:")) {
    note += "\nIf you keep your characters in the site's planner, /sync can update your item levels.";
    buttons.push(linkButton("Connect the planner", await connectUrl(env, user, origin)));
  }
  if (!post.hook && !can(i, MANAGE_WEBHOOKS)) {
    note += "\nTo show it under your own name and picture, a server admin has to allow me to manage webhooks. Then use /roster again.";
    buttons.push(linkButton("Allow it", inviteUrl(env)));
  }
  await answerLater(env, i, { content: note, components: [{ type: 1, components: buttons }] }, deps);
}

/**
 * GET /api/discord/link?code=  -> { name } of the Discord user who asked to connect
 * POST /api/discord/link { code } connects them to the signed-in account.
 */
export async function handleDiscordLink(req: Request, env: Env): Promise<Response> {
  if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
  const s = await getSession(req, env);
  if (!s) return json({ error: "Not signed in" }, 401);
  const post = req.method === "POST";
  if (!post && req.method !== "GET") return json({ error: "Method not allowed" }, 405, { allow: "GET, POST" });
  if (post && !sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  const code = post ? ((await req.json().catch(() => null)) as { code?: unknown } | null)?.code : new URL(req.url).searchParams.get("code");
  const who = typeof code === "string" && /^[0-9a-f]{24}$/.test(code) ? await read<{ id: string; name: string }>(env, `dcode:${code}`) : null;
  if (!who) return json({ error: "This link has expired. Use /roster in Discord again." }, 404);
  const { sub } = s.session.user;
  const linked = ((await env.LAH_KV.get(`dlink:${who.id}`)) ?? `discord:${who.id}`) === sub;
  if (!post) return json({ name: who.name, linked });
  if (!linked) {
    const ids = (await read<string[]>(env, `dlinks:${sub}`)) ?? [];
    await env.LAH_KV.put(`dlinks:${sub}`, JSON.stringify([...new Set([...ids, who.id])]));
    await env.LAH_KV.put(`dlink:${who.id}`, sub);
  }
  await env.LAH_KV.delete(`dcode:${code}`);
  return json({ ok: true, rosterCard: (await takeOverGuests(env, sub))?.rosterCard ?? null });
}
