/**
 * Friends (follow by friend code, read-only view of a friend's planner) and the admin-written TL;DR notes.
 *
 * Storage layout (profile, code and friends are in D1, the rest in KV; see userDb.ts):
 *   profile:<sub>  { code, name, picture }   public profile shown to people who added you
 *   code:<CODE>    <sub>                     friend code lookup
 *   friends:<sub>  string[] of subs          people this user added
 *   tldr           { notes, updatedAt }      site-wide notes, editable by ADMIN_EMAILS only
 *   tldrimg:<id>   { type, data }            an image attached to a note (base64), deleted when no note uses it
 *   guides         { sections, updatedAt }   the Guides page links, editable by ADMIN_EMAILS only
 *   guides:part2   same shape, for the Part 2 Guides page
 *   raidguides     { guides, updatedAt }     edited raid guide text by raid slug, editable by ADMIN_EMAILS only
 *   newstldr       { tldrs, updatedAt }      edited TL;DRs of official news posts by article URL, editable by ADMIN_EMAILS only
 *   autotldr       TL;DRs written automatically for new posts, see autoTldr.ts
 */
import { configured, getSession, isAdmin, json, randomId, sameOrigin, type Env, type ReadyEnv } from "./api.ts";
import { readAutoTldrs } from "./autoTldr.ts";
import type { GoogleUser } from "./google";
import { underDailyLimit } from "./userDb.ts";
import { imageLimitText, MAX_TLDR_BYTES, maxImageBytes } from "../src/lib/tldrLimit.ts";

export const MAX_FRIENDS = 50;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

interface Profile {
  code: string;
  name: string;
  picture: string;
}

export interface FriendView {
  code: string;
  name: string;
  picture: string;
  planner: unknown;
  updatedAt: string | null;
}

export interface TldrImage {
  id: string;
}

export interface TldrNote {
  id: string;
  title: string;
  body: string;
  /** Missing on notes last saved before publish dates were kept. */
  publishedAt?: string;
  /** Last edit; the same as publishedAt until the note is edited. */
  updatedAt: string;
  images?: TldrImage[];
}

const readJson = async <T>(env: ReadyEnv, key: string): Promise<T | null> => {
  const raw = await env.LAH_KV.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

function newCode(newId: () => string): string {
  const hex = newId();
  let out = "";
  for (let i = 0; out.length < 8; i += 2) out += CODE_ALPHABET[parseInt(hex.slice(i, i + 2), 16) % CODE_ALPHABET.length];
  return out;
}

export const normalizeCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** The user's profile, created with a fresh friend code on first use and kept in step with their Google name/picture. */
async function ensureProfile(env: ReadyEnv, user: GoogleUser, newId: () => string): Promise<Profile> {
  const key = `profile:${user.sub}`;
  const current = await readJson<Profile>(env, key);
  if (current?.code) {
    if (current.name !== user.name || current.picture !== user.picture) {
      const next = { ...current, name: user.name, picture: user.picture };
      await env.LAH_KV.put(key, JSON.stringify(next));
      return next;
    }
    return current;
  }
  let code = newCode(newId);
  for (let i = 0; i < 5 && (await env.LAH_KV.get(`code:${code}`)); i++) code = newCode(newId);
  const profile = { code, name: user.name, picture: user.picture };
  await env.LAH_KV.put(`code:${code}`, user.sub);
  await env.LAH_KV.put(key, JSON.stringify(profile));
  return profile;
}

async function friendList(env: ReadyEnv, sub: string): Promise<string[]> {
  const list = await readJson<unknown>(env, `friends:${sub}`);
  return Array.isArray(list) ? list.filter((s): s is string => typeof s === "string") : [];
}

async function view(env: ReadyEnv, sub: string): Promise<FriendView | null> {
  const profile = await readJson<Profile>(env, `profile:${sub}`);
  if (!profile) return null;
  const stored = await readJson<{ data?: { planner?: unknown }; updatedAt?: string }>(env, `data:${sub}`);
  // Friends see only your planner: no Google/Discord account name or photo (they use your top character's name and a letter avatar).
  return { code: profile.code, name: "", picture: "", planner: stored?.data?.planner ?? null, updatedAt: stored?.updatedAt ?? null };
}

async function listResponse(env: ReadyEnv, sub: string, code: string, status = 200) {
  const subs = await friendList(env, sub);
  const friends = (await Promise.all(subs.map((s) => view(env, s)))).filter((f): f is FriendView => f !== null);
  return json({ code, friends }, status);
}

/** GET / POST { code } / DELETE ?code=  /api/friends */
export async function handleFriends(req: Request, env: Env, deps: { newId?: () => string } = {}): Promise<Response> {
  if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
  const s = await getSession(req, env);
  if (!s) return json({ error: "Sign in to add friends" }, 401);
  const me = s.session.user;
  const profile = await ensureProfile(env, me, deps.newId ?? randomId);

  if (req.method === "GET") return listResponse(env, me.sub, profile.code);
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  if (!(await underDailyLimit(env, "friend", me.sub))) return json({ error: "Too many friend changes today. Please try again tomorrow." }, 429);

  if (req.method === "POST") {
    let body: { code?: unknown };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return json({ error: "Invalid body" }, 400);
    }
    const code = typeof body.code === "string" ? normalizeCode(body.code) : "";
    if (code.length !== 8) return json({ error: "Friend codes are 8 letters and numbers" }, 400);
    if (code === profile.code) return json({ error: "That's your own code" }, 400);
    const sub = await env.LAH_KV.get(`code:${code}`);
    if (!sub) return json({ error: "No one has that friend code" }, 404);
    const list = await friendList(env, me.sub);
    if (!list.includes(sub)) {
      if (list.length >= MAX_FRIENDS) return json({ error: `You can add up to ${MAX_FRIENDS} friends` }, 400);
      await env.LAH_KV.put(`friends:${me.sub}`, JSON.stringify([...list, sub]));
    }
    return listResponse(env, me.sub, profile.code);
  }

  if (req.method === "DELETE") {
    const code = normalizeCode(new URL(req.url).searchParams.get("code") ?? "");
    const sub = code ? await env.LAH_KV.get(`code:${code}`) : null;
    if (sub) {
      const list = await friendList(env, me.sub);
      await env.LAH_KV.put(`friends:${me.sub}`, JSON.stringify(list.filter((x) => x !== sub)));
    }
    return listResponse(env, me.sub, profile.code);
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, POST, DELETE" });
}

const MAX_NOTES = 100;
export const MAX_IMAGES_PER_NOTE = 50;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const IMAGE_ID = /^[0-9a-f]{32}$/;

function cleanNotes(input: unknown, now: string): TldrNote[] | null {
  if (!Array.isArray(input) || input.length > MAX_NOTES) return null;
  const out: TldrNote[] = [];
  for (const n of input) {
    if (!n || typeof n !== "object") return null;
    const { id, title, body, publishedAt, updatedAt, images } = n as Record<string, unknown>;
    if (typeof id !== "string" || !id || id.length > 64) return null;
    if (typeof title !== "string" || title.length > 120) return null;
    if (typeof body !== "string" || body.length > 20_000) return null;
    if (images !== undefined && (!Array.isArray(images) || images.length > MAX_IMAGES_PER_NOTE)) return null;
    const imgs = ((images as unknown[] | undefined) ?? []).map((i) => (i as { id?: unknown })?.id);
    if (!imgs.every((i): i is string => typeof i === "string" && IMAGE_ID.test(i))) return null;
    out.push({
      id,
      title: title.trim(),
      body,
      ...(typeof publishedAt === "string" && !Number.isNaN(Date.parse(publishedAt)) ? { publishedAt } : {}),
      updatedAt: typeof updatedAt === "string" && updatedAt ? updatedAt : now,
      ...(imgs.length ? { images: imgs.map((i) => ({ id: i })) } : {}),
    });
  }
  return out;
}

/** When the notes last changed, for the "new" dots. */
export const tldrUpdated = async (env: Env) => (configured(env) ? ((await readJson<{ updatedAt?: string }>(env, "tldr"))?.updatedAt ?? undefined) : undefined);

/** GET (anyone) / PUT { notes } (admins only)  /api/tldr */
export async function handleTldr(req: Request, env: Env, deps: { now?: () => number } = {}): Promise<Response> {
  const s = configured(env) ? await getSession(req, env) : null;
  const canEdit = configured(env) && isAdmin(env, s?.session.user);

  if (req.method === "GET") {
    const stored = configured(env) ? await readJson<{ notes?: TldrNote[]; updatedAt?: string }>(env, "tldr") : null;
    return json({ notes: stored?.notes ?? [], updatedAt: stored?.updatedAt ?? null, canEdit });
  }

  if (req.method === "PUT") {
    if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    if (!canEdit) return json({ error: "Only the site owner can edit these notes" }, 403);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_TLDR_BYTES) return json({ error: "Too large" }, 413);
    const now = new Date(deps.now?.() ?? Date.now()).toISOString();
    let notes: TldrNote[] | null = null;
    try {
      notes = cleanNotes((JSON.parse(text) as { notes?: unknown }).notes, now);
    } catch {
      /* fall through */
    }
    if (!notes) return json({ error: "Expected { notes: [{ id, title, body, images? }] }" }, 400);
    const before = await readJson<{ notes?: TldrNote[] }>(env, "tldr");
    const record = { notes, updatedAt: now };
    await env.LAH_KV.put("tldr", JSON.stringify(record));
    // Drop images no note uses any more.
    const used = new Set(notes.flatMap((n) => n.images?.map((i) => i.id) ?? []));
    const gone = (before?.notes ?? []).flatMap((n) => n.images?.map((i) => i.id) ?? []).filter((id) => !used.has(id));
    await Promise.all(gone.map((id) => env.LAH_KV.delete(`tldrimg:${id}`)));
    return json({ ...record, canEdit });
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, PUT" });
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * POST /api/tldr/images            (admins) upload one image; body is the raw image, content-type image/*.
 * GET  /api/tldr/images/<id>       serve an image.
 * Images are only kept while a saved note uses them.
 */
export async function handleTldrImage(req: Request, env: Env, deps: { newId?: () => string } = {}): Promise<Response> {
  if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
  const id = new URL(req.url).pathname.replace(/^\/api\/tldr\/images\/?/, "").replace(/\/$/, "");

  if (req.method === "GET") {
    if (!IMAGE_ID.test(id)) return json({ error: "Not found" }, 404);
    const img = await readJson<{ type: string; data: string }>(env, `tldrimg:${id}`);
    if (!img) return json({ error: "Not found" }, 404);
    return new Response(fromBase64(img.data), {
      headers: {
        "content-type": IMAGE_TYPES.has(img.type) ? img.type : "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  }

  if (req.method === "POST" && !id) {
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    const s = await getSession(req, env);
    if (!isAdmin(env, s?.session.user)) return json({ error: "Only the site owner can add images" }, 403);
    const type = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!IMAGE_TYPES.has(type)) return json({ error: "Use a PNG, JPEG, WebP or GIF image" }, 415);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length === 0) return json({ error: "Empty image" }, 400);
    if (bytes.length > maxImageBytes(type)) return json({ error: `Image is too large (${imageLimitText(type)})` }, 413);
    // The bigger GIF allowance is only for real GIFs.
    if (type === "image/gif" && String.fromCharCode(...bytes.subarray(0, 4)) !== "GIF8") return json({ error: "That file isn't a GIF" }, 415);
    const newId = (deps.newId ?? randomId)().slice(0, 32);
    await env.LAH_KV.put(`tldrimg:${newId}`, JSON.stringify({ type, data: toBase64(bytes) }));
    return json({ id: newId, url: `/api/tldr/images/${newId}` }, 201);
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, POST" });
}

/* ---------- Guides page (admin-editable link list) ---------- */

export interface StoredGuideLink {
  title: string;
  blurb: string;
  url: string;
}

export interface StoredGuideSection {
  title: string;
  links: StoredGuideLink[];
}

const MAX_GUIDE_SECTIONS = 30;
const MAX_GUIDE_LINKS = 60;
const MAX_GUIDES_BYTES = 128 * 1024;

const isHttpUrl = (u: string) => {
  try {
    const p = new URL(u).protocol;
    return p === "https:" || p === "http:";
  } catch {
    return false;
  }
};

export function cleanGuides(input: unknown): StoredGuideSection[] | null {
  if (!Array.isArray(input) || input.length > MAX_GUIDE_SECTIONS) return null;
  const out: StoredGuideSection[] = [];
  for (const s of input) {
    const { title, links } = (s ?? {}) as Record<string, unknown>;
    if (typeof title !== "string" || !title.trim() || title.length > 60) return null;
    if (!Array.isArray(links) || links.length > MAX_GUIDE_LINKS) return null;
    const clean: StoredGuideLink[] = [];
    for (const l of links) {
      const { title: lt, blurb, url } = (l ?? {}) as Record<string, unknown>;
      if (typeof lt !== "string" || !lt.trim() || lt.length > 60) return null;
      if (blurb !== undefined && (typeof blurb !== "string" || blurb.length > 120)) return null;
      if (typeof url !== "string" || url.length > 500 || !isHttpUrl(url)) return null;
      clean.push({ title: lt.trim(), blurb: typeof blurb === "string" ? blurb.trim() : "", url });
    }
    out.push({ title: title.trim(), links: clean });
  }
  return out;
}

/**
 * GET (anyone) / PUT { sections } (admins only)  /api/guides (Part 1 list) or /api/guides?set=part2
 * `sections` is null until the owner first edits the page; the site then shows its built-in list.
 */
export async function handleGuides(req: Request, env: Env, deps: { now?: () => number } = {}): Promise<Response> {
  const s = configured(env) ? await getSession(req, env) : null;
  const canEdit = configured(env) && isAdmin(env, s?.session.user);
  const key = new URL(req.url).searchParams.get("set") === "part2" ? "guides:part2" : "guides";

  if (req.method === "GET") {
    const stored = configured(env) ? await readJson<{ sections?: StoredGuideSection[]; updatedAt?: string }>(env, key) : null;
    return json({ sections: stored?.sections ?? null, updatedAt: stored?.updatedAt ?? null, canEdit });
  }

  if (req.method === "PUT") {
    if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    if (!canEdit) return json({ error: "Only the site owner can edit guides" }, 403);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_GUIDES_BYTES) return json({ error: "Too large" }, 413);
    let sections: StoredGuideSection[] | null = null;
    try {
      sections = cleanGuides((JSON.parse(text) as { sections?: unknown }).sections);
    } catch {
      /* fall through */
    }
    if (!sections) return json({ error: "Expected { sections: [{ title, links: [{ title, blurb, url }] }] } with http(s) links" }, 400);
    const record = { sections, updatedAt: new Date(deps.now?.() ?? Date.now()).toISOString() };
    await env.LAH_KV.put(key, JSON.stringify(record));
    return json({ ...record, canEdit });
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, PUT" });
}

/* ---------- Class builds and Codex (admin-editable) ---------- */

const MAX_PAGE_BYTES = 256 * 1024;
const YOUTUBE_ID = /^[\w-]{11}$/;
const ITEM_ICON = /^[a-z0-9-]{1,40}$/;

/** A trimmed, non-empty string of at most `max` characters, or null. */
const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null);
const optional = (v: unknown, max: number) => (v === undefined || v === "" ? "" : str(v, max));
const link = (v: unknown) => (typeof v === "string" && v.length <= 1000 && isHttpUrl(v) ? v : null);
/** Every entry cleaned, or null if the list is too long or any entry is invalid. */
const cleanList = <T>(v: unknown, max: number, clean: (x: Record<string, unknown>) => T | null): T[] | null => {
  if (!Array.isArray(v) || v.length > max) return null;
  const out = v.map((x) => clean((x ?? {}) as Record<string, unknown>));
  return out.includes(null) ? null : (out as T[]);
};

export function cleanBuildsPage(v: unknown) {
  const p = (v ?? {}) as Record<string, unknown>;
  const classes = cleanList(p.classes, 100, (c) => {
    const [name, archetype, url, specs] = [str(c.name, 40), str(c.archetype, 40), link(c.url), cleanLines(c.specs, 4, 60)];
    return name && archetype && url && specs?.length ? { name, archetype, specs, url, support: c.support === true } : null;
  });
  const guides = cleanList(p.guides, 40, (g) => {
    const [title, blurb, url] = [str(g.title, 80), optional(g.blurb, 160), link(g.url)];
    return title && blurb !== null && url ? { title, blurb, url } : null;
  });
  const videos = cleanList(p.videos, 40, (x) => {
    const [title, by] = [str(x.title, 80), optional(x.by, 60)];
    return title && by !== null && typeof x.id === "string" && YOUTUBE_ID.test(x.id) ? { id: x.id, title, by } : null;
  });
  return classes && guides && videos ? { classes, guides, videos } : null;
}

export function cleanCodexPage(v: unknown) {
  const items = cleanList((v as Record<string, unknown> | null)?.items, 300, (i) => {
    const [name, kr, category, use, sources] = [str(i.name, 80), optional(i.kr, 80), str(i.category, 40), str(i.use, 400), cleanLines(i.sources, 20, 160)];
    const href = i.href === undefined || i.href === "" ? "" : link(i.href);
    if (!name || kr === null || !category || !use || !sources?.length || href === null || typeof i.icon !== "string" || !ITEM_ICON.test(i.icon)) return null;
    return { icon: i.icon, name, kr, category, use, sources: [...new Set(sources)], ...(i.translated === true ? { translated: true as const } : {}), ...(href ? { href } : {}) };
  });
  return items ? { items } : null;
}

const PAGES: Record<string, (v: unknown) => object | null> = { builds: cleanBuildsPage, codex: cleanCodexPage };

/**
 * GET (anyone) / PUT { content } (admins only)  /api/pages?page=builds or ?page=codex
 * `content` is null until the owner first edits that page; the site then shows its built-in content.
 */
export async function handlePages(req: Request, env: Env, deps: { now?: () => number } = {}): Promise<Response> {
  const page = new URL(req.url).searchParams.get("page") ?? "";
  if (!Object.hasOwn(PAGES, page)) return json({ error: "Unknown page" }, 404);
  const s = configured(env) ? await getSession(req, env) : null;
  const canEdit = configured(env) && isAdmin(env, s?.session.user);
  const key = `page:${page}`;

  if (req.method === "GET") {
    const stored = configured(env) ? await readJson<{ content?: object; updatedAt?: string }>(env, key) : null;
    return json({ content: stored?.content ?? null, updatedAt: stored?.updatedAt ?? null, canEdit });
  }

  if (req.method === "PUT") {
    if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    if (!canEdit) return json({ error: "Only the site owner can edit this page" }, 403);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_PAGE_BYTES) return json({ error: "Too large" }, 413);
    let content: object | null = null;
    try {
      content = PAGES[page]((JSON.parse(text) as { content?: unknown }).content);
    } catch {
      /* fall through */
    }
    if (!content) return json({ error: "Something is missing, too long, or a link isn't a full web address" }, 400);
    const record = { content, updatedAt: new Date(deps.now?.() ?? Date.now()).toISOString() };
    await env.LAH_KV.put(key, JSON.stringify(record));
    return json({ ...record, canEdit });
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, PUT" });
}

/* ---------- Raid guide text (admin-editable) ---------- */

export interface GuideMechanicText {
  at?: string;
  name: string;
  tip: string;
}

export interface GuideGateText {
  name: string;
  boss: string;
  bossType?: string;
  weakness?: string;
  hard: GuideMechanicText[];
  nightmare: string[];
}

/** The editable text of one raid guide. Item levels, gold and minimum DPS stay in the site's data. */
export interface GuideText {
  /** Older saves: one type / weakness for the whole raid (gates now have their own). */
  bossType?: string;
  weakness?: string;
  general: string[];
  nightmareGeneral: string[];
  gates: GuideGateText[];
}

const RAID_SLUG = /^[a-z0-9-]{1,40}$/;
const MAX_RAIDGUIDES_BYTES = 256 * 1024;

const cleanLines = (v: unknown, max = 40, len = 600): string[] | null => {
  if (!Array.isArray(v) || v.length > max) return null;
  const out: string[] = [];
  for (const s of v) {
    if (typeof s !== "string" || s.length > len) return null;
    if (s.trim()) out.push(s.trim());
  }
  return out;
};

export function cleanGuideText(v: unknown): GuideText | null {
  const t = v as Record<string, unknown> | null;
  if (!t || typeof t !== "object") return null;
  const general = cleanLines(t.general);
  const nightmareGeneral = cleanLines(t.nightmareGeneral);
  if (!general || !nightmareGeneral || !Array.isArray(t.gates) || t.gates.length === 0 || t.gates.length > 6) return null;
  const short = (x: unknown) => (x === undefined ? "" : typeof x === "string" && x.length <= 40 ? x.trim() : null);
  const gates: GuideGateText[] = [];
  for (const g of t.gates) {
    const x = (g ?? {}) as Record<string, unknown>;
    if (typeof x.name !== "string" || typeof x.boss !== "string" || x.name.length > 60 || x.boss.length > 80) return null;
    const nightmare = cleanLines(x.nightmare);
    if (!nightmare || !Array.isArray(x.hard) || x.hard.length > 40) return null;
    const hard: GuideMechanicText[] = [];
    for (const m of x.hard) {
      const y = (m ?? {}) as Record<string, unknown>;
      if (typeof y.name !== "string" || typeof y.tip !== "string" || y.name.length > 100 || y.tip.length > 800) return null;
      if (y.at !== undefined && (typeof y.at !== "string" || y.at.length > 24)) return null;
      if (!y.name.trim() && !y.tip.trim()) continue;
      hard.push({ ...(typeof y.at === "string" && y.at.trim() ? { at: y.at.trim() } : {}), name: y.name.trim(), tip: y.tip.trim() });
    }
    const gateType = short(x.bossType);
    const gateWeak = short(x.weakness);
    if (gateType === null || gateWeak === null) return null;
    const info = "bossType" in x || "weakness" in x ? { bossType: gateType, weakness: gateWeak } : {};
    gates.push({ name: x.name.trim(), boss: x.boss.trim(), ...info, hard, nightmare });
  }
  const bossType = short(t.bossType);
  const weakness = short(t.weakness);
  if (bossType === null || weakness === null) return null;
  return { ...(bossType ? { bossType } : {}), ...(weakness ? { weakness } : {}), general, nightmareGeneral, gates };
}

/**
 * GET (anyone) / PUT { slug, text } (admins only)  /api/raidguides
 * `text: null` resets that guide to the site's built-in text. GET returns only the guides that were edited.
 */
export async function handleRaidGuides(req: Request, env: Env, deps: { now?: () => number } = {}): Promise<Response> {
  const s = configured(env) ? await getSession(req, env) : null;
  const canEdit = configured(env) && isAdmin(env, s?.session.user);
  const read = async () => (configured(env) ? await readJson<{ guides?: Record<string, GuideText>; updatedAt?: string }>(env, "raidguides") : null);

  if (req.method === "GET") {
    const stored = await read();
    return json({ guides: stored?.guides ?? {}, updatedAt: stored?.updatedAt ?? null, canEdit });
  }

  if (req.method === "PUT") {
    if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    if (!canEdit) return json({ error: "Only the site owner can edit raid guides" }, 403);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_RAIDGUIDES_BYTES) return json({ error: "Too large" }, 413);
    let body: { slug?: unknown; text?: unknown } = {};
    try {
      body = JSON.parse(text) as typeof body;
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (typeof body.slug !== "string" || !RAID_SLUG.test(body.slug)) return json({ error: "Unknown raid" }, 400);
    const clean = body.text === null ? null : cleanGuideText(body.text);
    if (body.text !== null && !clean) return json({ error: "Some text is too long, or a gate is missing its name" }, 400);
    const guides = { ...((await read())?.guides ?? {}) };
    if (clean) guides[body.slug] = clean;
    else delete guides[body.slug];
    const record = { guides, updatedAt: new Date(deps.now?.() ?? Date.now()).toISOString() };
    await env.LAH_KV.put("raidguides", JSON.stringify(record));
    return json({ ...record, canEdit });
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, PUT" });
}

// ---------- News TL;DRs ----------

export interface NewsTldrText {
  sections: { heading: string; points: string[] }[];
}

const NEWS_ARTICLE = /^https:\/\/www\.playlostark\.com\/[a-z-]+\/news\/articles\/[a-z0-9-]{1,200}$/;
const MAX_NEWSTLDR_BYTES = 64 * 1024;
const MAX_NEWSTLDRS = 50;

/** Trims a TL;DR and drops blank points and empty sections; null if it is malformed or too long. */
export function cleanNewsTldr(input: unknown): NewsTldrText | null {
  const raw = (input as { sections?: unknown } | null)?.sections;
  if (!Array.isArray(raw) || raw.length > 20) return null;
  const sections: NewsTldrText["sections"] = [];
  for (const sec of raw as { heading?: unknown; points?: unknown }[]) {
    if (typeof sec?.heading !== "string" || sec.heading.length > 120) return null;
    if (!Array.isArray(sec.points) || sec.points.length > 40) return null;
    if (!sec.points.every((p): p is string => typeof p === "string" && p.length <= 800)) return null;
    const points = sec.points.map((p) => p.trim()).filter(Boolean);
    if (points.length) sections.push({ heading: sec.heading.trim(), points });
  }
  return sections.length ? { sections } : null;
}

/** GET (anyone) / PUT { url, tldr } (admins only; tldr: null resets to the built-in one)  /api/newstldr */
export async function handleNewsTldr(req: Request, env: Env, deps: { now?: () => number } = {}): Promise<Response> {
  const s = configured(env) ? await getSession(req, env) : null;
  const canEdit = configured(env) && isAdmin(env, s?.session.user);
  const read = async () => (configured(env) ? await readJson<{ tldrs?: Record<string, NewsTldrText>; updatedAt?: string }>(env, "newstldr") : null);

  if (req.method === "GET") {
    const [stored, auto] = await Promise.all([read(), env.LAH_KV ? readAutoTldrs(env.LAH_KV) : null]);
    return json({ tldrs: stored?.tldrs ?? {}, auto: auto?.tldrs ?? {}, updatedAt: stored?.updatedAt ?? null, canEdit });
  }

  if (req.method === "PUT") {
    if (!configured(env)) return json({ error: "Sign-in is not configured" }, 503);
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    if (!canEdit) return json({ error: "Only the site owner can edit news TL;DRs" }, 403);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_NEWSTLDR_BYTES) return json({ error: "Too large" }, 413);
    let body: { url?: unknown; tldr?: unknown } = {};
    try {
      body = JSON.parse(text) as typeof body;
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (typeof body.url !== "string" || !NEWS_ARTICLE.test(body.url)) return json({ error: "Not an official news article" }, 400);
    const clean = body.tldr === null ? null : cleanNewsTldr(body.tldr);
    if (body.tldr !== null && !clean) return json({ error: "Some text is too long, or the TL;DR is empty" }, 400);
    const tldrs = { ...((await read())?.tldrs ?? {}) };
    delete tldrs[body.url];
    if (clean) tldrs[body.url] = clean;
    // Keep only the most recently saved ones.
    const keys = Object.keys(tldrs);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_NEWSTLDRS))) delete tldrs[k];
    const record = { tldrs, updatedAt: new Date(deps.now?.() ?? Date.now()).toISOString() };
    await env.LAH_KV.put("newstldr", JSON.stringify(record));
    return json({ ...record, canEdit });
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, PUT" });
}
