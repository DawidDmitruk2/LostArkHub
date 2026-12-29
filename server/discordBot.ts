/**
 * The Discord bot: posts a player's roster (the text from Share roster) as a normal message with class icons, and keeps
 * it up to date. It runs in the Worker: Discord calls /api/discord/interactions when someone uses it.
 *
 *   /roster       posts your roster in this channel, with an Edit button that only works for you
 *   /editroster   opens the text to edit; saving changes the site and every posted roster
 *
 * Changes on the site reach Discord through `updatePosts`, called after each save. The class icons are emojis of the bot
 * itself, so no server needs them. Both the icons and the commands are set up by `setupBot`.
 *
 * Stored: dlink:<discord id> -> account, dlinks:<account> -> its discord ids, rosterposts:<account> -> posted messages,
 * dcode:<code> -> a Discord user waiting to connect their site account (15 minutes). In KV: bot:setup.
 */
import { CLASSES } from "../src/data/classes.ts";
import { loadPlanner, type PlannerState } from "../src/lib/planner.ts";
import { MAX_TEXT, defaultRoster, discordText, emojiName, loadRosterCard, rosterUrl, updateLevels } from "../src/lib/rosterText.ts";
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
  wait?: (ms: number) => Promise<void>;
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

const COMMANDS = [
  { name: "roster", type: 1, description: "Post your Lost Ark roster here. It stays up to date.", contexts: [0], integration_types: [0] },
  { name: "editroster", type: 1, description: "Edit your Lost Ark roster", contexts: [0], integration_types: [0] },
];
/** Change this when COMMANDS changes. */
const COMMANDS_VERSION = 1;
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
}
const MAX_POSTS = 10;
const MAX_MESSAGE = 2000;

const plannerOf = (data: Record<string, unknown>): PlannerState | null => loadPlanner(data.planner);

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

const messageBody = (content: string, owner?: string) => ({
  content,
  allowed_mentions: { parse: [] },
  flags: 4, // No link previews.
  ...(owner ? { components: [{ type: 1, components: [{ type: 2, style: 2, label: "Edit", custom_id: `edit:${owner}` }] }] } : {}),
});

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
    const res = await call(env, "PATCH", `/channels/${p.channel}/messages/${p.message}`, messageBody(content), deps.fetch);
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
  if (botReady(env)) for (const p of await postsOf(ready, sub)) await call(env, "DELETE", `/channels/${p.channel}/messages/${p.message}`, undefined, deps.fetch).catch(() => undefined);
  await env.LAH_KV.delete(`rosterposts:${sub}`);
  for (const id of (await read<string[]>(ready, `dlinks:${sub}`)) ?? []) if ((await env.LAH_KV.get(`dlink:${id}`)) === sub) await env.LAH_KV.delete(`dlink:${id}`);
  await env.LAH_KV.delete(`dlinks:${sub}`);
}

// ---- Requests from Discord ----

interface Interaction {
  type: number;
  token: string;
  channel_id?: string;
  app_permissions?: string;
  member?: { user: DiscordUser };
  user?: DiscordUser;
  message?: { id: string; channel_id: string };
  data?: { name?: string; custom_id?: string; components?: { component?: { value?: string } }[] };
}
interface DiscordUser {
  id: string;
  username: string;
  global_name?: string | null;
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
const whisper = (content: string, link?: { label: string; url: string }) =>
  reply(4, { content, flags: 64, ...(link ? { components: [{ type: 1, components: [{ type: 2, style: 5, ...link }] }] } : {}) });

const editor = (text: string) =>
  reply(9, {
    custom_id: "save",
    title: "Edit your roster",
    components: [
      {
        type: 18,
        label: "Roster",
        description: "Item levels follow your planner. Others: :bard: Name - 1710",
        component: { type: 4, custom_id: "text", style: 2, value: text, max_length: MAX_TEXT, required: true },
      },
    ],
  });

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
  if (i.type === 3 && i.data?.custom_id !== `edit:${user.id}`) return whisper("Only the owner can edit this roster. Post your own with /roster.");

  const sub = (await env.LAH_KV.get(`dlink:${user.id}`)) ?? `discord:${user.id}`;
  const saved = await read<Saved>(env, `data:${sub}`);
  const text = saved?.data ? rosterText(saved.data) : null;
  if (!saved?.data || text === null) {
    const code = randomId().slice(0, 24);
    await env.LAH_KV.put(`dcode:${code}`, JSON.stringify({ id: user.id, name: user.global_name || user.username }), { expirationTtl: 900 });
    return whisper("I don't have your roster yet. Open the planner, sign in and add your characters. Then use /roster again.", { label: "Open the planner", url: `${origin}/planner?discord=${code}` });
  }

  if (i.type === 3 || (i.type === 2 && i.data?.name === "editroster")) return editor(text);

  const setup = await readSetup(env);
  if (!setupDone(setup)) ctx.waitUntil(setupBot(env, deps));

  if (i.type === 5) {
    const next = i.data?.components?.[0]?.component?.value?.slice(0, MAX_TEXT);
    if (typeof next !== "string") return whisper("Something went wrong. Please try again.");
    if (!(await underDailyLimit(env, "save", sub))) return whisper("Too many changes today. Please try again tomorrow.");
    const data = { ...saved.data, rosterCard: { text: next, editedAt: Date.now() } };
    await env.LAH_KV.put(`data:${sub}`, JSON.stringify({ data, updatedAt: new Date().toISOString() } satisfies Saved));
    ctx.waitUntil(updatePosts(env, sub, data, deps));
    // Opened from a posted roster: change that message right away.
    return i.message ? reply(7, messageBody(rosterMessage(data, setup.emojis)!)) : whisper("Saved");
  }

  // /roster
  if (i.type !== 2 || !i.channel_id) return whisper("Something went wrong. Please try again.");
  const VIEW_CHANNEL = 1n << 10n;
  if (i.app_permissions && (BigInt(i.app_permissions) & (VIEW_CHANNEL | 8n)) === 0n) return whisper("I can't see this channel, so I couldn't keep your roster up to date. Ask a server admin to give me View Channel here.");
  if (!(await underDailyLimit(env, "save", sub))) return whisper("Too many changes today. Please try again tomorrow.");
  const content = rosterMessage(saved.data, setup.emojis)!;
  ctx.waitUntil(rememberPost(env, sub, i.token, i.channel_id, content, deps));
  return reply(4, messageBody(content, user.id));
}

/** Looks up the message Discord made from our answer, so it can be updated later. Replaces the account's older post in that channel. */
async function rememberPost(env: ReadyBot, sub: string, token: string, channel: string, sent: string, deps: Deps): Promise<void> {
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  for (const pause of [700, 1500, 3000, 6000]) {
    await wait(pause);
    const res = await call(env, "GET", `/webhooks/${env.DISCORD_CLIENT_ID}/${token}/messages/@original`, undefined, deps.fetch);
    if (!res.ok) continue;
    const { id } = (await res.json()) as { id: string };
    const posts = await postsOf(env, sub);
    for (const old of posts.filter((p) => p.channel === channel)) await call(env, "DELETE", `/channels/${channel}/messages/${old.message}`, undefined, deps.fetch);
    await savePosts(env, sub, [...posts.filter((p) => p.channel !== channel), { channel, message: id, sent }]);
    return;
  }
  console.error("Roster post: message not found");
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
  return json({ ok: true });
}
