/**
 * Shareable raid group links.
 *
 *   POST /api/share        { groups, region }  -> { id }   saves a snapshot (anyone, rate limited by the Worker)
 *   GET  /api/share/<id>                       -> { groups, region, createdAt }
 *
 * Only what the shared page shows is stored: group raid/difficulty/title/time and each player's name, class,
 * item level and role. Friend codes and where a player came from are dropped. Links expire after 180 days.
 */
import { json, randomId, sameOrigin, type Env, type KV } from "./api";

export const SHARE_ID = /^[0-9a-f]{12}$/;
const TTL = 60 * 60 * 24 * 180;
const MAX_BYTES = 32 * 1024;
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
  const id = new URL(req.url).pathname.replace(/^\/api\/share\/?/, "").replace(/\/$/, "");

  if (req.method === "GET" && id) {
    if (!SHARE_ID.test(id)) return json({ error: "Not found" }, 404);
    const raw = await kv.get(`share:${id}`);
    if (!raw) return json({ error: "This link has expired or doesn't exist" }, 404);
    return new Response(raw, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" } });
  }

  if (req.method === "POST" && !id) {
    if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_BYTES) return json({ error: "Too many groups to share at once" }, 413);
    let clean: ReturnType<typeof cleanShare> = null;
    try {
      clean = cleanShare(JSON.parse(text));
    } catch {
      /* fall through */
    }
    if (!clean) return json({ error: "Nothing to share" }, 400);
    const newId = (deps.newId ?? randomId)().slice(0, 12);
    const payload: SharePayload = { ...clean, createdAt: new Date(deps.now?.() ?? Date.now()).toISOString() };
    await kv.put(`share:${newId}`, JSON.stringify(payload), { expirationTtl: TTL });
    return json({ id: newId }, 201);
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, POST" });
}
