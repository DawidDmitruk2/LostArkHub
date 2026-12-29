/**
 * Shareable raid group links.
 *
 *   POST /api/share            { groups, region, image? }  -> { id }   saves a snapshot (anyone, rate limited by the Worker)
 *   GET  /api/share/<id>                                   -> { groups, region, createdAt, image? }
 *   GET  /api/share/<id>/image.png                         -> the preview picture drawn by the browser (for Discord etc.)
 *
 * Only what the shared page shows is stored: group raid/difficulty/title/time and each player's name, class,
 * item level and role. Friend codes and where a player came from are dropped. Links expire after 180 days.
 */
import { json, randomId, sameOrigin, type Env, type KV } from "./api.ts";
import { ipKey, underDailyLimit } from "./userDb.ts";

export const SHARE_ID = /^[0-9a-f]{12}$/;
const TTL = 60 * 60 * 24 * 180;
const MAX_BYTES = 700 * 1024;
/** The preview picture (PNG) may be at most this big. */
export const MAX_IMAGE_BYTES = 450 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MAX_GROUPS = 30;

export interface SharedMember {
  name: string;
  className?: string;
  ilvl?: number;
  role?: "dps" | "support";
}

export interface SharedGroup {
  raidId: string;
  mode: number;
  size: 4 | 8;
  title: string;
  when: string;
  slots: (SharedMember | null)[];
}

export interface SharePayload {
  groups: SharedGroup[];
  region: "NA" | "CE";
  createdAt: string;
  /** True when a preview picture was saved with the share. */
  image?: boolean;
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** A PNG data URL's base64 part, if it really is a PNG of an acceptable size. */
export function pngFromDataUrl(v: unknown): string | null {
  if (typeof v !== "string" || !v.startsWith("data:image/png;base64,")) return null;
  const b64 = v.slice("data:image/png;base64,".length);
  const bytes = fromBase64(b64);
  if (!bytes || bytes.length > MAX_IMAGE_BYTES || bytes.length < 8) return null;
  return PNG_SIGNATURE.every((b, i) => bytes[i] === b) ? b64 : null;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function cleanMember(v: unknown): SharedMember | null {
  if (!v || typeof v !== "object") return null;
  const m = v as Record<string, unknown>;
  const name = str(m.name, 24);
  if (!name) return null;
  const ilvl = Number(m.ilvl);
  return {
    name,
    ...(str(m.className, 30) ? { className: str(m.className, 30) } : {}),
    ...(ilvl > 0 && ilvl < 3000 ? { ilvl: Math.floor(ilvl) } : {}),
    ...(m.role === "dps" || m.role === "support" ? { role: m.role } : {}),
  };
}

export function cleanShare(input: unknown): Omit<SharePayload, "createdAt"> | null {
  const b = input as { groups?: unknown; region?: unknown } | null;
  if (!b || !Array.isArray(b.groups) || b.groups.length === 0 || b.groups.length > MAX_GROUPS) return null;
  const groups: SharedGroup[] = [];
  for (const g of b.groups) {
    const x = (g ?? {}) as Record<string, unknown>;
    const raidId = str(x.raidId, 40);
    const size = x.size === 4 ? 4 : x.size === 8 ? 8 : null;
    if (!raidId || !size || !Array.isArray(x.slots)) return null;
    const slots = Array.from({ length: size }, (_, i) => cleanMember((x.slots as unknown[])[i]));
    groups.push({ raidId, mode: Math.max(0, Math.min(9, Math.floor(Number(x.mode) || 0))), size, title: str(x.title, 40), when: str(x.when, 40), slots });
  }
  return { groups, region: b.region === "CE" ? "CE" : "NA" };
}

export async function handleShare(req: Request, env: Env, deps: { newId?: () => string; now?: () => number } = {}): Promise<Response> {
  const kv: KV | undefined = env.LAH_KV;
  if (!kv) return json({ error: "Sharing isn't available on this server" }, 503);
  const rest = new URL(req.url).pathname.replace(/^\/api\/share\/?/, "").replace(/\/$/, "");
  const [id = "", sub = ""] = rest.split("/");

  if (req.method === "GET" && id && sub === "image.png") {
    if (!SHARE_ID.test(id)) return json({ error: "Not found" }, 404);
    const b64 = await kv.get(`shareimg:${id}`);
    const bytes = b64 ? fromBase64(b64) : null;
    if (!bytes) return json({ error: "Not found" }, 404);
    return new Response(bytes, {
      headers: { "content-type": "image/png", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" },
    });
  }

  if (req.method === "GET" && id && !sub) {
    if (!SHARE_ID.test(id)) return json({ error: "Not found" }, 404);
    const raw = await kv.get(`share:${id}`);
    if (!raw) return json({ error: "This link has expired or doesn't exist" }, 404);
    return new Response(raw, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" } });
  }

  if (req.method === "POST" && !rest) {
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_BYTES) return json({ error: "Too many groups to share at once" }, 413);
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      /* fall through */
    }
    const clean = cleanShare(body);
    if (!clean) return json({ error: "Nothing to share" }, 400);
    const now = deps.now?.();
    if (!(await underDailyLimit(env, "share", ipKey(req), now))) return json({ error: "You've shared a lot of groups today. Please try again tomorrow." }, 429);
    // The picture is optional: a share still works (with a text preview) if it's missing, not a valid PNG or can't be saved.
    let image = pngFromDataUrl((body as { image?: unknown }).image);
    if (image && !(await underDailyLimit(env, "sharePicture", "all", now))) image = null;
    const newId = (deps.newId ?? randomId)().slice(0, 12);
    if (image) await kv.put(`shareimg:${newId}`, image, { expirationTtl: TTL }).catch(() => (image = null));
    const payload: SharePayload = { ...clean, createdAt: new Date(deps.now?.() ?? Date.now()).toISOString(), ...(image ? { image: true } : {}) };
    await kv.put(`share:${newId}`, JSON.stringify(payload), { expirationTtl: TTL });
    return json({ id: newId }, 201);
  }

  if (req.method === "GET") return json({ error: "Not found" }, 404);
  return json({ error: "Method not allowed" }, 405, { allow: "GET, POST" });
}
