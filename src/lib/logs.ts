/**
 * Reads a character's public clear logs from lostark.bible and turns them into planner gate clears.
 * Boss names come from LOA Logs' encounter list (github.com/snoww/loa-logs, src/lib/constants/encounters.ts).
 */
import { raidById } from "../data/plannerRaids.ts";
import type { PlannerState } from "./planner";
import { ROSTER_ORIGIN, hydrate, type RosterRegion } from "./roster.ts";

export interface LogEntry {
  /** lostark.bible log id (the log lives at /logs/<id>). */
  id?: string;
  boss: string;
  difficulty: string;
  /** Epoch milliseconds. */
  timestamp: number;
  /** The character's damage per second in this clear. */
  dps?: number;
  /** Played as a support (lostark.bible logs buffed DPS for supports). */
  support?: boolean;
  /** Support buff uptimes, 0-1: AP, Brand, Identity, T (hyper awakening skill). */
  buffs?: number[];
  /** Rank against other clears of the same fight, 0-1. */
  percentile?: number;
  /** Percentile normalised for party buffs, 0-1 (DPS clears only). */
  normalizedPercentile?: number;
  /** Fight length in milliseconds. */
  duration?: number;
  /** The character died during the fight. */
  dead?: boolean;
}

export type CharacterLogs = { logs: LogEntry[] } | { error: string };

export interface LogsPayload {
  region: RosterRegion;
  results: Record<string, CharacterLogs>;
}

/** Boss name -> planner raid id and 0-based gate. */
const BOSS_GATES: Record<string, { raidId: string; gate: number }> = {
  "Thaemine, Master of Darkness": { raidId: "mordum", gate: 0 },
  Infernas: { raidId: "mordum", gate: 0 },
  "Blossoming Fear, Naitreya": { raidId: "mordum", gate: 1 },
  "Mordum, the Abyssal Punisher": { raidId: "mordum", gate: 2 },
  "Mordum's Hammer": { raidId: "mordum", gate: 2 },
  "Flash of Punishment": { raidId: "mordum", gate: 2 },
  "Act 4: Covetous Master Echidna": { raidId: "armoche", gate: 0 },
  "Brelshaza, Ember in the Ashes": { raidId: "armoche", gate: 0 },
  "Armoche, Sentinel of the Abyss": { raidId: "armoche", gate: 1 },
  "Abyss Lord Kazeros": { raidId: "kazeros", gate: 0 },
  "Abyssal Afterimage": { raidId: "kazeros", gate: 0 },
  "Archdemon Kazeros": { raidId: "kazeros", gate: 1 },
  "Death Incarnate Kazeros": { raidId: "kazeros", gate: 1 },
  "Witch of Agony, Serca": { raidId: "serca", gate: 0 },
  "Corvus Tul Rak": { raidId: "serca", gate: 1 },
  "Archbishop Arcenos": { raidId: "cathedral", gate: 0 },
  "Arcenos, Vanguard of Fanaticism": { raidId: "cathedral", gate: 1 },
  "Belgardin, Arbiter of Death": { raidId: "belgardin", gate: 0 },
  "Phaetus An Kragma": { raidId: "belgardin", gate: 1 },
};

/**
 * Planner raid id and gate for one log, or null when the boss isn't tracked.
 * Extreme clears ("Extreme Normal" / "Extreme Hard") count for the raid's single-gate Extreme version.
 */
export function gateForLog(log: Pick<LogEntry, "boss" | "difficulty">): { raidId: string; gate: number } | null {
  const hit = BOSS_GATES[log.boss];
  if (!hit) return null;
  if (/^extreme/i.test(log.difficulty)) {
    const id = `${hit.raidId}-extreme`;
    return raidById(id) ? { raidId: id, gate: 0 } : null;
  }
  return hit;
}

/** Gates cleared at or after `since`, as raid id -> sorted gate indexes. */
export function clearsSince(logs: LogEntry[], since: number): Record<string, number[]> {
  const out: Record<string, Set<number>> = {};
  for (const log of logs) {
    if (!(log.timestamp >= since)) continue;
    const g = gateForLog(log);
    if (g) (out[g.raidId] ??= new Set()).add(g.gate);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort((a, b) => a - b)]));
}

/** Difficulty of the most recent clear of each raid since `since`, as raid id -> difficulty name. */
export function clearModesSince(logs: LogEntry[], since: number): Record<string, string> {
  const out: Record<string, { difficulty: string; at: number }> = {};
  for (const log of logs) {
    if (!(log.timestamp >= since)) continue;
    const g = gateForLog(log);
    if (g && (!out[g.raidId] || log.timestamp > out[g.raidId].at)) out[g.raidId] = { difficulty: log.difficulty, at: log.timestamp };
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.difficulty]));
}

/** Error for a character whose lostark.bible logs aren't public (the planner explains how to fix it). */
export const LOGS_PRIVATE = "Logs are private";

interface RawLog {
  id?: unknown;
  boss: string;
  difficulty?: unknown;
  timestamp?: unknown;
  dps?: unknown;
  bdps?: unknown;
  rContribution?: unknown;
  buffs?: unknown;
  isDead?: unknown;
  percentile?: unknown;
  normalizedPercentile?: unknown;
  duration?: unknown;
}

/** Planner raid name and 1-based gate for a log (gate left out for single-gate raids); null for untracked fights. */
export function describeLog(log: Pick<LogEntry, "boss" | "difficulty">): { raid: string; gate?: number } | null {
  const hit = BOSS_GATES[log.boss];
  const g = gateForLog(log);
  const raid = g ? raidById(g.raidId) : undefined;
  if (!hit || !raid) return null;
  return { raid: raid.name, ...(raid.gates > 1 ? { gate: hit.gate + 1 } : {}) };
}

/** Short raid + gate label, e.g. "Kazeros G2", or "Kazeros Extreme" for a single-gate raid. */
export function raidGateLabel(log: Pick<LogEntry, "boss" | "difficulty">): string | null {
  const d = describeLog(log);
  return d ? (d.gate ? `${d.raid} G${d.gate}` : d.raid) : null;
}

/** Parse a `/character/<region>/<name>/logs/__data.json` response. */
export function parseLogs(body: unknown): { logs: LogEntry[] } | { redirect: string } | { error: string } {
  const b = body as { type?: string; location?: string; nodes?: ({ data?: unknown[] } | null)[] };
  if (b?.type === "redirect" && typeof b.location === "string") return { redirect: b.location };
  const roots = (b?.nodes ?? []).map((node) => (Array.isArray(node?.data) ? (hydrate(node.data) as Record<string, unknown> | undefined) : undefined));
  // lostark.bible shows "Logs for this character are not public" when logs are switched off or the character has no header.
  const noHeader = roots.some((r) => r && "header" in r && !r.header);
  for (const root of roots as ({ logs?: unknown; logsEnabled?: unknown; isPublic?: unknown } | undefined)[]) {
    if (!root || !("logs" in root)) continue;
    if (root.logsEnabled === false || root.isPublic === false || noHeader) return { error: LOGS_PRIVATE };
    const list = Array.isArray(root.logs) ? root.logs : [];
    const logs = list
      .filter((l): l is RawLog => !!l && typeof l.boss === "string")
      .map((l): LogEntry => {
        const support = l.bdps !== undefined || l.rContribution !== undefined;
        const buffs = Array.isArray(l.buffs) && l.buffs.every((b) => typeof b === "number") ? (l.buffs as number[]) : undefined;
        return {
          ...(typeof l.id === "string" && /^[\w-]+$/.test(l.id) ? { id: l.id } : {}),
          boss: l.boss,
          difficulty: String(l.difficulty ?? ""),
          timestamp: Number(l.timestamp) || 0,
          ...(typeof l.dps === "number" ? { dps: l.dps } : {}),
          ...(support ? { support: true } : {}),
          ...(support && buffs ? { buffs } : {}),
          ...(typeof l.percentile === "number" ? { percentile: l.percentile } : {}),
          ...(typeof l.normalizedPercentile === "number" ? { normalizedPercentile: l.normalizedPercentile } : {}),
          ...(typeof l.duration === "number" ? { duration: l.duration } : {}),
          ...(l.isDead === true ? { dead: true } : {}),
        };
      });
    return { logs };
  }
  return { error: "No logs found" };
}

/** A log's page on lostark.bible. */
export const logPageUrl = (id: string) => `${ROSTER_ORIGIN}/logs/${encodeURIComponent(id)}`;

/** How long the server waits for lostark.bible per request; a slow page shouldn't hold up the whole roster. */
export const UPSTREAM_TIMEOUT_MS = 8000;

const logsUrl = (path: string) => `${ROSTER_ORIGIN}${path.replace(/\/$/, "")}/logs/__data.json`;

/** Fetch one character's recent logs, following lostark.bible's name-capitalisation redirects. */
export async function fetchLogs(region: RosterRegion, name: string, f: typeof fetch = fetch): Promise<CharacterLogs> {
  let path = `/character/${region}/${encodeURIComponent(name.trim())}`;
  for (let hop = 0; hop < 3; hop++) {
    const res = await f(logsUrl(path), {
      headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", accept: "application/json" },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (res.status === 403) throw new Error("lostark.bible refused the request from this server");
    if (res.status === 404) return { error: "Character not found on lostark.bible" };
    if (!res.ok) return { error: `lostark.bible responded ${res.status}` };
    const parsed = parseLogs(await res.json());
    if ("redirect" in parsed) {
      path = parsed.redirect.replace(/\/logs\/?$/, "");
      continue;
    }
    return parsed;
  }
  return { error: "Too many redirects" };
}

/** Fetch several characters' logs with limited parallelism. Throws only if lostark.bible blocks this server. */
export async function fetchManyLogs(region: RosterRegion, names: string[], f: typeof fetch = fetch, parallel = 4) {
  const results: Record<string, CharacterLogs> = {};
  const queue = [...names];
  const worker = async () => {
    for (let n = queue.shift(); n !== undefined; n = queue.shift()) {
      try {
        results[n] = await fetchLogs(region, n, f);
      } catch (err) {
        if (err instanceof Error && /refused/.test(err.message)) throw err;
        const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        results[n] = { error: timedOut ? "lostark.bible took too long to answer" : err instanceof Error ? err.message : "Lookup failed" };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, names.length) }, worker));
  return results;
}

/** sessionStorage key holding when the planner was last synced from logs (the planner and home page share it). */
export const LOG_SYNC_KEY = "lah.logsync";

/** How long the browser waits for /api/logs before trying once more. */
const CLIENT_TIMEOUT_MS = 30_000;

/**
 * Browser side: the roster's logs from /api/logs, with a time limit and one retry, so a slow or stuck
 * request (lostark.bible is often slow right after a clear is uploaded) can't leave the page loading forever.
 */
export async function fetchRosterLogs(region: RosterRegion, names: string[], fresh = false): Promise<LogsPayload> {
  const url = `/api/logs?region=${region}&names=${encodeURIComponent(names.join(","))}`;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS), ...(fresh || attempt > 0 ? { cache: "no-store" as const } : {}) });
      const body = (await res.json()) as LogsPayload | { error: string; blocked?: boolean };
      if (!res.ok || "error" in body) {
        const blocked = "blocked" in body && body.blocked;
        throw Object.assign(
          new Error(blocked ? "lostark.bible isn't accepting requests from this site right now. Tick gates by hand for now." : "error" in body ? body.error : `Sync failed (${res.status})`),
          { final: true },
        );
      }
      return body;
    } catch (err) {
      const final = !!(err as { final?: boolean }).final;
      if (final || attempt >= 1) {
        const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        throw timedOut ? new Error("lostark.bible is taking too long. Try again in a minute.") : err;
      }
    }
  }
}

/**
 * Browser side: logs for characters that may play on different regions, one /api/logs call per region,
 * merged into one result keyed by name. A region whose call fails marks only its own characters with the error;
 * the call throws only when every region failed.
 */
export async function fetchCharacterLogs(chars: { name: string; region: RosterRegion }[], fresh = false): Promise<LogsPayload["results"]> {
  const byRegion = new Map<RosterRegion, string[]>();
  for (const c of chars) byRegion.set(c.region, [...(byRegion.get(c.region) ?? []), c.name]);
  const groups = [...byRegion];
  const settled = await Promise.allSettled(groups.map(([region, names]) => fetchRosterLogs(region, names, fresh)));
  if (settled.every((s) => s.status === "rejected")) throw (settled[0] as PromiseRejectedResult).reason;
  const results: LogsPayload["results"] = {};
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") Object.assign(results, s.value.results);
    else for (const n of groups[i][1]) results[n] = { error: s.reason instanceof Error ? s.reason.message : "Lookup failed" };
  });
  return results;
}

/** Per-character gate clears and difficulties since `since`, keyed by planner character id. */
export function rosterClears(state: Pick<PlannerState, "characters">, results: LogsPayload["results"], since: number) {
  const byName = new Map(Object.entries(results).map(([n, r]) => [n.toLowerCase(), r]));
  const clears: Record<string, Record<string, number[]>> = {};
  const modes: Record<string, Record<string, string>> = {};
  const misses: string[] = [];
  const hidden: string[] = [];
  let withLogs = 0;
  for (const c of state.characters) {
    const r = byName.get(c.name.toLowerCase());
    if (r && "error" in r && r.error === LOGS_PRIVATE) hidden.push(c.name);
    else if (!r || "error" in r) misses.push(c.name);
    else {
      if (r.logs.length) withLogs++;
      clears[c.id] = clearsSince(r.logs, since);
      modes[c.id] = clearModesSince(r.logs, since);
    }
  }
  return { clears, modes, misses, hidden, withLogs };
}

/** A log tagged with the character it belongs to (as lostark.bible spells the name). */
export type NamedLog = LogEntry & { name: string };

/** Each character's `limit` latest logs, newest first; characters with no logs (or an error) are left out. */
export function latestLogsByName(results: LogsPayload["results"], limit: number): Record<string, NamedLog[]> {
  const out: Record<string, NamedLog[]> = {};
  for (const [name, r] of Object.entries(results)) {
    if (!("logs" in r) || r.logs.length === 0) continue;
    out[name] = r.logs
      .map((l) => ({ ...l, name }))
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit);
  }
  return out;
}

/** The roster's `limit` latest logs across all characters, newest first. */
export const latestAcross = (byName: Record<string, NamedLog[]>, limit: number): NamedLog[] =>
  Object.values(byName)
    .flat()
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, limit);

/** A result where lostark.bible timed out for someone: not worth caching, the next visit should ask again. */
export const isPartial = (results: LogsPayload["results"]) => Object.values(results).some((r) => "error" in r && /too long/.test(r.error));
