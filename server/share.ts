/**
 * Live links to raid groups. A link only points to a group in the owner's saved data, so it always shows the group as
 * it is now; nothing is copied. Making one needs an account, opening one doesn't.
 *
 *   GET    /api/share          -> { links: { <group id or "all">: <link id> } }   your links
 *   POST   /api/share { group } -> { id }   makes a link for one group ("all" for every group), or returns the one it has
 *   GET    /api/share/<id>     -> { groups, region, updatedAt }   anyone
 *   DELETE /api/share/<id>     stops a link (its owner, or the site owner)
 *
 * Stored as share:<id> { sub, group } and shares:<sub> { <group>: <id> }. Friend codes and where a player came from are
 * never sent. A link stops by itself when its group or its owner's account is deleted.
 */
import { configured, getSession, isAdmin, json, randomId, sameOrigin, type Env, type ReadyEnv } from "./api.ts";
import { underDailyLimit } from "./userDb.ts";

export const SHARE_ID = /^[0-9a-f]{12}$/;
/** The "group" of a link that shows all of the owner's groups. */
export const ALL_GROUPS = "all";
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
  /** When the owner's data was last saved. */
  updatedAt: string | null;
}

interface ShareTarget {
  sub: string;
  group: string;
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

/** Only what the shared page shows of a saved group, or null if it isn't a valid one. */
function cleanGroup(v: unknown): SharedGroup | null {
  const x = (v ?? {}) as Record<string, unknown>;
  const raidId = str(x.raidId, 40);
  const size = x.size === 4 ? 4 : x.size === 8 ? 8 : null;
  if (!raidId || !size || !Array.isArray(x.slots)) return null;
  const slots = Array.from({ length: size }, (_, i) => cleanMember((x.slots as unknown[])[i]));
  return { raidId, mode: Math.max(0, Math.min(9, Math.floor(Number(x.mode) || 0))), size, title: str(x.title, 40), when: str(x.when, 40), slots };
}

async function read<T>(env: ReadyEnv, key: string): Promise<T | null> {
  try {
    return JSON.parse((await env.LAH_KV.get(key)) ?? "null") as T | null;
  } catch {
    return null;
  }
}

/** The owner's saved groups (as stored, with their ids). */
async function savedGroups(env: ReadyEnv, sub: string) {
  const stored = await read<{ data?: { groups?: unknown; planner?: { region?: unknown } }; updatedAt?: string }>(env, `data:${sub}`);
  const groups = Array.isArray(stored?.data?.groups) ? (stored.data.groups as { id?: unknown }[]) : [];
  return { groups, region: stored?.data?.planner?.region === "CE" ? ("CE" as const) : ("NA" as const), updatedAt: stored?.updatedAt ?? null };
}

const linksOf = async (env: ReadyEnv, sub: string) => (await read<Record<string, string>>(env, `shares:${sub}`)) ?? {};

/** What a link shows right now, or null when it doesn't exist or has stopped. */
export async function liveShare(env: ReadyEnv, id: string): Promise<SharePayload | null> {
  if (!SHARE_ID.test(id)) return null;
  const target = await read<Partial<ShareTarget>>(env, `share:${id}`);
  if (!target?.sub || !target.group) return null;
  const saved = await savedGroups(env, target.sub);
  const picked = target.group === ALL_GROUPS ? saved.groups.slice(0, MAX_GROUPS) : saved.groups.filter((g) => g?.id === target.group);
  const groups = picked.map(cleanGroup).filter((g): g is SharedGroup => g !== null);
  return groups.length ? { groups, region: saved.region, updatedAt: saved.updatedAt } : null;
}

/** Ends all of an account's links (when it is deleted). */
export async function stopAllShares(env: ReadyEnv, sub: string): Promise<void> {
  for (const id of Object.values(await linksOf(env, sub))) await env.LAH_KV.delete(`share:${id}`);
  await env.LAH_KV.delete(`shares:${sub}`);
}

export async function handleShare(req: Request, env: Env, deps: { newId?: () => string } = {}): Promise<Response> {
  if (!configured(env)) return json({ error: "Sharing isn't available on this server" }, 503);
  const id = new URL(req.url).pathname.replace(/^\/api\/share\/?/, "").replace(/\/$/, "");

  if (req.method === "GET" && id) {
    const live = await liveShare(env, id);
    return live ? json(live) : json({ error: "This link doesn't exist or is no longer shared" }, 404);
  }

  const s = await getSession(req, env);
  if (!s) return json({ error: "Sign in to use live links" }, 401);
  const { sub } = s.session.user;
  if (req.method === "GET") return json({ links: await linksOf(env, sub) });
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);

  if (req.method === "POST" && !id) {
    const body = (await req.json().catch(() => null)) as { group?: unknown } | null;
    const group = str(body?.group, 64);
    const { groups } = await savedGroups(env, sub);
    if (!group || !groups.some((g) => group === ALL_GROUPS || g?.id === group)) return json({ error: "That group isn't saved to your account yet" }, 400);
    const links = await linksOf(env, sub);
    if (links[group]) return json({ id: links[group] });
    if (!(await underDailyLimit(env, "share", sub))) return json({ error: "You've made a lot of links today. Please try again tomorrow." }, 429);
    const newId = (deps.newId ?? randomId)().slice(0, 12);
    await env.LAH_KV.put(`share:${newId}`, JSON.stringify({ sub, group } satisfies ShareTarget));
    // Forget the links of groups that are gone.
    const kept: Record<string, string> = { [group]: newId };
    for (const [g, old] of Object.entries(links)) {
      if (g === ALL_GROUPS || groups.some((x) => x?.id === g)) kept[g] = old;
      else await env.LAH_KV.delete(`share:${old}`);
    }
    await env.LAH_KV.put(`shares:${sub}`, JSON.stringify(kept));
    return json({ id: newId }, 201);
  }

  if (req.method === "DELETE" && SHARE_ID.test(id)) {
    const target = await read<Partial<ShareTarget>>(env, `share:${id}`);
    if (!target?.sub) return json({ ok: true });
    if (target.sub !== sub && !isAdmin(env, s.session.user)) return json({ error: "Only the person who shared this can stop it" }, 403);
    await env.LAH_KV.delete(`share:${id}`);
    const rest = Object.fromEntries(Object.entries(await linksOf(env, target.sub)).filter(([, x]) => x !== id));
    await env.LAH_KV.put(`shares:${target.sub}`, JSON.stringify(rest));
    return json({ ok: true });
  }

  return json({ error: "Method not allowed" }, 405, { allow: "GET, POST, DELETE" });
}
