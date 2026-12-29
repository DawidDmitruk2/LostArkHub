/**
 * The Discord bot: posts a player's roster (the text from Share roster) as a normal message with class icons, and keeps
 * it up to date. It runs in the Worker: Discord calls /api/discord/interactions when someone uses it.
 *
 *   /roster       posts your roster in this channel. Discord shows buttons on a message to everyone, so Edit is only in
 *                 the private answer to the command, and in the message's right-click menu (Apps, Edit roster). It goes through a
 *                 webhook of the bot, so it shows your name and picture; without Manage Webhooks the bot posts it itself.
 *                 Used again in the same channel, it updates the message where it is.
 *   /editroster   opens the text to edit; saving changes the site and every posted roster
 *   /addcharacter pick a class (its icon, or typed with suggestions), then name and item level
 *   /sync         reads item levels again, like opening the planner does; needs an account
 *
 * Without an account, /roster opens a text box to fill in. That text is kept like account data, for "guest:<discord id>",
 * and moves to the account once there is one. Saving an empty text removes the posted rosters (and a guest's text).
 *
 * Changes on the site reach Discord through `updatePosts`, called after each save. The class icons are emojis of the bot
 * itself, so no server needs them. Both the icons and the commands are set up by `setupBot`.
 *
 * Stored: dlink:<discord id> -> account, dlinks:<account> -> its discord ids, rosterposts:<account> -> posted messages,
 * dcode:<code> -> a Discord user waiting to connect their site account (15 minutes). In KV: bot:setup.
 */
import { CLASSES } from "../src/data/classes.ts";
import { loadPlanner, type PlannerState } from "../src/lib/planner.ts";
import { BOT_PERMISSIONS, MAX_TEXT, addToRoster, defaultRoster, discordText, emojiName, findClasses, loadRosterCard, rosterUrl, sectionsOf, setLevels, updateLevels } from "../src/lib/rosterText.ts";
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
const COMMANDS = [
  { name: "roster", type: 1, description: "Post your Lost Ark roster here. It stays up to date.", contexts: [0], integration_types: [0] },
  { name: "editroster", type: 1, description: "Edit your Lost Ark roster", contexts: [0], integration_types: [0] },
  {
    name: "addcharacter",
    type: 1,
    description: "Add a character to your roster",
    contexts: [0],
    integration_types: [0],
    options: [{ name: "class", type: 3, description: "Start typing a class, or leave it out to pick an icon", required: false, autocomplete: true }],
  },
  { name: "sync", type: 1, description: "Update your item levels now (needs a Lost Ark Hub account)", contexts: [0], integration_types: [0] },
  // In the right-click menu of a message.
  { name: EDIT_MENU, type: 3, contexts: [0], integration_types: [0] },
];
/** Change this when COMMANDS changes. */
const COMMANDS_VERSION = 4;
/** Uploads per run: the free plan allows 50 outside requests per run. */
const ICONS_PER_RUN = 20;

interface Setup {
  commands?: number;
  /** Emoji id per class name. */
  emojis: Record<string, string>;
}
const readSetup = async (env: ReadyEnv): Promise<Setup> => (await read<Setup>(env, "bot:setup")) ?? { emojis: {} };
const setupDone = (s: Setup) => s.commands === COMMANDS_VERSION && CLASSES.every((c) => s.emojis[c.name]);

async function toBase64(res: Response): Promise<string> {
  let s = "";
  for (const b of new Uint8Array(await res.arrayBuffer())) s += String.fromCharCode(b);
  return btoa(s);
}

/** Registers the commands and uploads class icons that are missing. Stops when Discord says to slow down; the next run goes on. */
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
    for (const { name } of CLASSES) {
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
  /** The text it shows, so nothing is sent when that stays the same. */
  sent: string;
  /** "<id>/<token>" of the webhook it was posted with; without one, the bot posted it itself. */
  hook?: string;
  /** Set when the message is in a thread (webhooks belong to the channel above it). */
  thread?: true;
}
const MAX_POSTS = 10;
const MAX_MESSAGE = 2000;

const plannerOf = (data: Record<string, unknown>): PlannerState | null => loadPlanner(data.planner);

const hasCharacters = (data: Record<string, unknown>) => !!plannerOf(data)?.characters.length;

/** The roster text as last edited, with item levels that went up since; null when there is nothing to show yet. */
function rosterText(data: Record<string, unknown>): string | null {
  const planner = plannerOf(data);
  const card = loadRosterCard(data.rosterCard) ?? (planner?.characters.length ? defaultRoster(planner) : null);
  return card && updateLevels(card.text, planner?.characters ?? []);
}

export function rosterMessage(data: Record<string, unknown>, emojis: Record<string, string>): string | null {
  const text = rosterText(data);
  if (text === null) return null;
  const planner = plannerOf(data);
  const lines = discordText(text, planner?.characters ?? [], planner ? rosterUrl(planner) : "https://lostark.bible", (c) => (emojis[c] ? `<:${emojiName(c)}:${emojis[c]}> ` : "")).split("\n");
  // Icons take up part of the 2,000 characters a message can have.
  let cut = false;
  while (lines.join("\n").length > MAX_MESSAGE - 2) {
    lines.pop();
    cut = true;
  }
  return (lines.join("\n") + (cut ? "\n…" : "")).trim() || "*Empty roster*";
}

const messageBody = (content: string) => ({
  content,
  allowed_mentions: { parse: [] },
  flags: 4, // No link previews.
  components: [], // Rosters posted by an older version had an Edit button that everyone could see.
});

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
  const content = rosterMessage(data, (await readSetup(env)).emojis);
  if (content === null || posts.every((p) => p.sent === content)) return;
  const kept: Post[] = [];
  for (const p of posts) {
    if (p.sent === content) {
      kept.push(p);
      continue;
    }
    const res = await onPost(env, p, "PATCH", messageBody(content), deps);
    // 404: the message or its channel was deleted. Anything else is tried again at the next save.
    if (res.status !== 404) kept.push(res.ok ? { ...p, sent: content } : p);
    if (!res.ok && res.status !== 404) console.error("Roster post:", res.status);
  }
  await savePosts(env, sub, kept);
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
  data?: { name?: string; target_id?: string; custom_id?: string; options?: { name: string; value?: string; focused?: boolean }[]; components?: { component?: { custom_id?: string; value?: string; values?: string[] } }[] };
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
const EXAMPLE = "Your name\n\n-----MAIN-----\n:bard: Character - 1750\n\n-----Gold earners-----\n:breaker: Character - 1730\n\n-----Bench-----\n:reaper: Character - 1700";

/** The text box. `then` is what saving does: "save" changes the posted rosters, "post" also posts one here. */
const editor = (text: string, then: "save" | "post", planner: boolean) =>
  reply(9, {
    custom_id: then,
    title: then === "post" ? "Write your roster" : "Edit your roster",
    components: [
      {
        type: 18,
        label: "Roster",
        description: planner ? "Item levels follow your planner. Others: :bard: Name - 1710" : "Start a line with the class for its icon, like :bard: Name - 1710",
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

/** Name, item level and, when the roster has several, the section to add it to. */
function characterBox(className: string, text: string): Response {
  const sections = sectionsOf(text).slice(0, 25);
  return reply(9, {
    custom_id: `add:${className}`,
    title: `Add character: ${className}`,
    components: [
      { type: 18, label: "Name", component: { type: 4, custom_id: "name", style: 1, max_length: 24, required: true } },
      { type: 18, label: "Item level", component: { type: 4, custom_id: "ilvl", style: 1, max_length: 7, required: false, placeholder: "1710" } },
      ...(sections.length > 1
        ? [{ type: 18, label: "Section", component: { type: 3, custom_id: "section", options: sections.map((s, n) => ({ label: s.title.slice(0, 100), value: String(n), default: n === sections.length - 1 })) } }]
        : []),
    ],
  });
}

/**
 * Reads item levels from lostark.bible like the planner does when it opens, puts them in the planner and the roster text,
 * and says what changed. Only characters that are in the planner and were found change in the text.
 */
async function syncLevels(env: ReadyBot, sub: string, saved: Saved, origin: string, deps: Deps): Promise<string> {
  const changes: ((s: PlannerState) => PlannerState)[] = [];
  const ask = deps.lookup ?? (((path: string) => rosterLookup({ request: new Request(origin + path) })) as unknown as typeof fetch);
  const found = new Set<string>();
  const lookup = (async (path: string) => {
    const res = await ask(path);
    if (res.ok) for (const m of ((await res.clone().json()) as { members: { name: string }[] }).members) found.add(m.name.toLowerCase());
    return res;
  }) as unknown as typeof fetch;
  await refreshFromRosters(plannerOf(saved.data)!, (fn) => void changes.push(fn), lookup);
  if (!changes.length) return "Couldn't find your characters on lostark.bible right now. Please try again later.";
  // The lookups take a moment: use what's saved now, not what was saved before them.
  const now = (await read<Saved>(env, `data:${sub}`)) ?? saved;
  const before = plannerOf(now.data);
  if (!before) return "Your planner is empty.";
  const planner = changes.reduce((s, fn) => fn(s), before);
  const level = (n?: number) => Math.floor(n ?? 0);
  const changed = planner.characters.flatMap((c) => {
    const old = before.characters.find((b) => b.id === c.id)?.ilvl;
    return level(old) === level(c.ilvl) ? [] : [`${c.name}: ${old ? level(old) : "?"} → ${level(c.ilvl)}`];
  });
  const data: Record<string, unknown> = { ...now.data, planner };
  const card = loadRosterCard(now.data.rosterCard);
  const text = card && setLevels(card.text, planner.characters.filter((c) => found.has(c.name.toLowerCase()))).slice(0, MAX_TEXT);
  const newText = !!card && text !== card.text;
  if (newText) data.rosterCard = { text, editedAt: Date.now() };
  if (changed.length || newText) await env.LAH_KV.put(`data:${sub}`, JSON.stringify({ data, updatedAt: new Date().toISOString() } satisfies Saved));
  await updatePosts(env, sub, data, deps);
  if (changed.length) return `Updated:\n${changed.join("\n")}`.slice(0, MAX_MESSAGE);
  return newText ? "Updated the item levels in your roster." : "Everything is up to date.";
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
  if (i.type === 3 && !again && !adding && i.data?.custom_id !== `edit:${user.id}`) return whisper("Only the owner can edit this roster. Post your own with /roster.");

  if (i.type === 4) return reply(8, { choices: findClasses(String(i.data?.options?.find((o) => o.focused)?.value ?? "")).slice(0, 25).map((name) => ({ name, value: name })) });

  const { sub, saved } = await whose(env, user);
  const text = rosterText(saved.data);
  if (i.data?.name === "sync") return startSync();
  if (i.data?.name === "addcharacter" || adding) return addCharacter();
  const hasPlanner = hasCharacters(saved.data);
  if (i.type === 2 && i.data?.name === EDIT_MENU && !(await postsOf(env, sub)).some((p) => p.message === i.data?.target_id)) return whisper("This isn't your roster. Post your own with /roster.");
  if (i.type === 2 && text === null) return editor(EXAMPLE, "post", false);
  if ((i.type === 3 && !again) || (i.type === 2 && i.data?.name !== "roster")) return editor(text ?? EXAMPLE, "save", hasPlanner);

  const setup = await readSetup(env);
  if (!setupDone(setup)) ctx.waitUntil(setupBot(env, deps));

  if (i.type === 5) {
    const next = i.data?.components?.[0]?.component?.value?.slice(0, MAX_TEXT);
    if (typeof next !== "string") return whisper("Something went wrong. Please try again.");
    const post = i.data?.custom_id === "post";
    /** Opened from the bot's private answer, not from a posted roster. */
    const isPrivate = !!((i.message?.flags ?? 0) & 64);
    if (!next.trim()) {
      if (post) return whisper("Nothing to post: the text was empty.");
      ctx.waitUntil(removePosts(env, sub, deps));
      if (sub.startsWith("guest:")) await env.LAH_KV.delete(`data:${sub}`);
      return i.message && !isPrivate ? reply(6) : whisper("Your posted rosters are removed.");
    }
    if (!(await underDailyLimit(env, "save", sub))) return whisper("Too many changes today. Please try again tomorrow.");
    const data = { ...saved.data, rosterCard: { text: next, editedAt: Date.now() } };
    await env.LAH_KV.put(`data:${sub}`, JSON.stringify({ data, updatedAt: new Date().toISOString() } satisfies Saved));
    if (post) return startPost(data);
    ctx.waitUntil(updatePosts(env, sub, data, deps));
    // Opened from a posted roster: change that message right away.
    if (isPrivate) return reply(7, { content: "Saved. Your roster is up to date." });
    return i.message ? reply(7, messageBody(rosterMessage(data, setup.emojis)!)) : whisper("Saved");
  }

  // /roster, or "Post it again" from its answer
  if (i.type !== 2 && !again) return whisper("Something went wrong. Please try again.");
  if (!(await underDailyLimit(env, "save", sub))) return whisper("Too many changes today. Please try again tomorrow.");
  return startPost(saved.data);

  async function addCharacter(): Promise<Response> {
    if (i.type !== 5) {
      const typed = i.type === 3 ? i.data?.custom_id?.slice(4) : i.data?.options?.find((o) => o.name === "class")?.value;
      const className = typed && CLASSES.find((c) => emojiName(c.name) === emojiName(typed))?.name;
      return className ? characterBox(className, text ?? "") : classGrid((await readSetup(env)).emojis);
    }
    const field = (id: string) => i.data?.components?.find((c) => c.component?.custom_id === id)?.component;
    const className = i.data!.custom_id!.slice(4);
    const name = field("name")?.value?.trim() ?? "";
    const level = field("ilvl")?.value?.trim().replace(",", ".") ?? "";
    if (!CLASSES.some((c) => c.name === className) || !name) return whisper("Something went wrong. Please try again.");
    if (level && !/^\d{3,4}(\.\d+)?$/.test(level)) return whisper(`"${level}" isn't an item level. Use a number like 1710.`);
    const known = plannerOf(saved.data)?.characters.find((c) => c.name.toLowerCase() === name.toLowerCase())?.ilvl;
    const section = field("section")?.values?.[0];
    const next = addToRoster(text ?? "", { name, className, ilvl: level ? Number(level) : known }, section === undefined ? undefined : Number(section));
    if (next.length > MAX_TEXT) return whisper("Your roster is full: a Discord message can't be longer.");
    if (!(await underDailyLimit(env, "save", sub))) return whisper("Too many changes today. Please try again tomorrow.");
    const data = { ...saved.data, rosterCard: { text: next, editedAt: Date.now() } };
    await env.LAH_KV.put(`data:${sub}`, JSON.stringify({ data, updatedAt: new Date().toISOString() } satisfies Saved));
    const posted = (await postsOf(env, sub)).length > 0;
    ctx.waitUntil(updatePosts(env, sub, data, deps));
    const done = `Saved **${name}**.${posted ? "" : " Type /roster to post your roster."}`;
    const allowed_mentions = { parse: [] };
    return i.message ? reply(7, { flags: COMPONENTS_V2, components: [textPart(done)], allowed_mentions }) : reply(4, { content: done, flags: 64, allowed_mentions });
  }

  async function startSync(): Promise<Response> {
    if (sub.startsWith("guest:")) {
      const url = await connectUrl(env, user, origin);
      return reply(4, { content: "/sync needs a Lost Ark Hub account: it reads the characters in your planner there. Sign in, add them, then try again.", flags: 64, components: [{ type: 1, components: [linkButton("Open the planner", url)] }] });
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
    if (!can(i, VIEW_CHANNEL)) return whisper("I can't see this channel, so I couldn't keep your roster up to date. Ask a server admin to give me View Channel here.");
    ctx.waitUntil(
      postRoster(env, sub, i, user, rosterMessage(data, setup.emojis)!, again, origin, deps).catch((err) => {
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
async function createPost(env: ReadyBot, i: Interaction, user: DiscordUser, content: string, deps: Deps): Promise<Post | null> {
  const channel = i.channel_id!;
  const body = messageBody(content);
  const thread = [10, 11, 12].includes(i.channel?.type ?? 0);
  const home = thread ? i.channel?.parent_id : channel;
  const hook = home && can(i, MANAGE_WEBHOOKS) ? await webhookIn(env, home, deps) : null;
  if (hook) {
    const res = await call(env, "POST", `/webhooks/${hook}?wait=true&with_components=true${thread ? `&thread_id=${channel}` : ""}`, { ...body, ...lookOf(i, user) }, deps.fetch);
    if (res.ok) {
      const made = (await res.json()) as { id: string; content?: string };
      const post: Post = { channel, message: made.id, sent: content, hook, ...(thread ? { thread } : {}) };
      // If Discord dropped the class icons from it, the bot's own message is the better one.
      if (!content.includes("<:") || made.content?.includes("<:")) return post;
      console.error("Roster post: no class icons through the webhook");
      await onPost(env, post, "DELETE", undefined, deps);
    } else console.error("Roster webhook:", res.status, (await res.text()).slice(0, 300));
  }
  const res = await call(env, "POST", `/channels/${channel}/messages`, body, deps.fetch);
  return res.ok ? { channel, message: ((await res.json()) as { id: string }).id, sent: content } : null;
}

async function postRoster(env: ReadyBot, sub: string, i: Interaction, user: DiscordUser, content: string, again: boolean, origin: string, deps: Deps): Promise<void> {
  const channel = i.channel_id!;
  const posts = await postsOf(env, sub);
  const old = posts.find((p) => p.channel === channel);
  const others = posts.filter((p) => p.channel !== channel);
  // One the bot posted itself is replaced once it can be posted under the user's name.
  if (old && !again && (old.hook || !can(i, MANAGE_WEBHOOKS))) {
    const res = await onPost(env, old, "PATCH", messageBody(content), deps);
    if (res.ok) {
      await savePosts(env, sub, [...others, { ...old, sent: content }]);
      const show = linkButton("Show it", `https://discord.com/channels/${i.guild_id}/${channel}/${old.message}`);
      await answerLater(env, i, { content: "Your roster is already in this channel. It's up to date.", components: [{ type: 1, components: [editButton(user), show, { type: 2, style: 2, label: "Post it again", custom_id: "again" }] }] }, deps);
      return;
    }
  }
  const post = await createPost(env, i, user, content, deps);
  if (!post) return void (await answerLater(env, i, { content: "I'm not allowed to post here. Ask a server admin to give me Send Messages in this channel." }, deps));
  if (old) await onPost(env, old, "DELETE", undefined, deps);
  await savePosts(env, sub, [...others, post]);
  let note = "Posted. Only you see this message. To change your roster later, right-click it (hold it on a phone), then Apps, Edit roster. Or type /editroster.";
  const buttons: unknown[] = [editButton(user)];
  if (sub.startsWith("guest:")) {
    note += "\nIf you keep your characters in the site's planner, item levels update by themselves.";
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
