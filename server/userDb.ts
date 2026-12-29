/**
 * User data (sign-ins, planners, friends, shared groups) and daily usage counters, kept in Cloudflare D1.
 *
 * KV's free plan allows 1,000 writes a day, D1's 100,000. `withUserDb` swaps env.LAH_KV for a store with the same interface
 * that keeps user data in D1 and everything else (site content, share pictures) in KV, so the handlers don't change.
 * Data saved before D1 is still read from KV until its next save, which goes to D1: accounts move over as they're used.
 */
import type { Env, KV } from "./api.ts";

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}
export interface D1 {
  prepare(sql: string): D1Statement;
}

const USER_KEY = /^(session|sessions|data|profile|code|friends|share):/;
const TABLES = [
  "CREATE TABLE IF NOT EXISTS store (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires INTEGER)",
  "CREATE TABLE IF NOT EXISTS usage (day TEXT, key TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, key)) WITHOUT ROWID",
];

/** Runs a query, creating the tables first if this is a new database. */
async function query<T>(db: D1, sql: string, ...values: unknown[]): Promise<T | null> {
  const go = () => db.prepare(sql).bind(...values).first<T>();
  try {
    return await go();
  } catch (err) {
    if (!/no such table/i.test(String(err))) throw err;
    for (const t of TABLES) await db.prepare(t).run();
    return go();
  }
}

export function userStore(kv: KV, db: D1, now: () => number = Date.now): KV {
  return {
    async get(key) {
      if (!USER_KEY.test(key)) return kv.get(key);
      const row = await query<{ value: string; expires: number | null }>(db, "SELECT value, expires FROM store WHERE key = ?", key);
      if (row) return row.expires !== null && row.expires <= now() ? null : row.value;
      return kv.get(key);
    },
    async put(key, value, opts) {
      if (!USER_KEY.test(key)) return kv.put(key, value, opts);
      const expires = opts?.expirationTtl ? now() + opts.expirationTtl * 1000 : null;
      await query(db, "INSERT INTO store (key, value, expires) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, expires = excluded.expires", key, value, expires);
    },
    async delete(key) {
      // The old KV copy goes first: if that fails, nothing has been deleted yet and the caller can try again.
      if (!USER_KEY.test(key) || (await kv.get(key)) !== null) await kv.delete(key);
      if (USER_KEY.test(key)) await query(db, "DELETE FROM store WHERE key = ?", key);
    },
  };
}

export const withUserDb = <E extends Env>(env: E): E => (env.DB && env.LAH_KV ? { ...env, LAH_KV: userStore(env.LAH_KV, env.DB) } : env);

/** Most of each thing per day (UTC). Far above normal use; they stop one person from using up the site's free limits. */
export const DAILY = {
  /** Planner saves per account. */
  save: 200,
  /** Friends added or removed per account. */
  friend: 60,
  /** Sign-ins per account. */
  signin: 20,
  /** Shared raid groups per IP address. */
  share: 20,
  /** Share preview pictures for the whole site: they're the one thing visitors still write to KV. */
  sharePicture: 300,
} as const;

const today = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Counts one use of `what` by `who` and returns false once today's limit is reached. Without a database nothing is limited. */
export async function underDailyLimit(env: Env, what: keyof typeof DAILY, who: string, now = Date.now()): Promise<boolean> {
  if (!env.DB) return true;
  const row = await query(
    env.DB,
    "INSERT INTO usage (day, key, n) VALUES (?, ?, 1) ON CONFLICT (day, key) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n",
    today(now),
    `${what}:${who}`,
    DAILY[what],
  );
  return row !== null;
}

/** Removes expired sessions and links, and the counters of earlier days. */
export async function cleanUp(db: D1, now = Date.now()): Promise<void> {
  await query(db, "DELETE FROM store WHERE expires <= ?", now);
  await query(db, "DELETE FROM usage WHERE day < ?", today(now));
}

/** What to count a visitor's address as: IPv6 users get a whole /64 network, so only that part counts. */
export function ipKey(req: Request): string {
  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return all.slice(0, 4).map((h) => h.replace(/^0+(?=.)/, "")).join(":");
}
