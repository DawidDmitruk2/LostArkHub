/**
 * Reads a character's public clear logs from lostark.bible and turns them into planner gate clears.
 * Boss names come from LOA Logs' encounter list (github.com/snoww/loa-logs, src/lib/constants/encounters.ts).
 */
import { raidById } from "../data/plannerRaids";
import { ROSTER_ORIGIN, hydrate, type RosterRegion } from "./roster";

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
  percentile?: unknown;
  normalizedPercentile?: unknown;
  duration?: unknown;
}

/** Planner raid name and 1-based gate for a log, falling back to the boss name for untracked fights. */
export function describeLog(log: Pick<LogEntry, "boss" | "difficulty">): { raid: string; gate?: number } {
  const hit = BOSS_GATES[log.boss];
  const g = gateForLog(log);
  const raid = g ? raidById(g.raidId) : undefined;
  if (!hit || !raid) return { raid: log.boss };
  return { raid: raid.name, ...(raid.gates > 1 ? { gate: hit.gate + 1 } : {}) };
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
        };
      });
    return { logs };
  }
  return { error: "No logs found" };
}

/** A log's page on lostark.bible. */
export const logPageUrl = (id: string) => `${ROSTER_ORIGIN}/logs/${encodeURIComponent(id)}`;

const logsUrl = (path: string) => `${ROSTER_ORIGIN}${path.replace(/\/$/, "")}/logs/__data.json`;

/** Fetch one character's recent logs, following lostark.bible's name-capitalisation redirects. */
export async function fetchLogs(region: RosterRegion, name: string, f: typeof fetch = fetch): Promise<CharacterLogs> {
  let path = `/character/${region}/${encodeURIComponent(name.trim())}`;
  for (let hop = 0; hop < 3; hop++) {
    const res = await f(logsUrl(path), { headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", accept: "application/json" } });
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
        results[n] = { error: err instanceof Error ? err.message : "Lookup failed" };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, names.length) }, worker));
  return results;
}

/** Log id from a lostark.bible log link (or a bare id). */
export function logIdFromInput(input: string): string | null {
  const s = input.trim();
  const m = s.match(/lostark\.bible\/logs\/([\w-]+)/i) ?? s.match(/^\/?logs\/([\w-]+)/i) ?? s.match(/^([\w-]{4,24})$/);
  return m ? m[1] : null;
}

/** One player's line from a single log, shaped like a character's log entry. */
export type LogPlayer = LogEntry & { name: string; className?: string };

const SUPPORT_SPECS = new Set(["Desperate Salvation", "Blessed Aura", "Full Bloom", "Liberator"]);
type RawStats = Partial<Record<"damageDealt" | "dps" | "buffedBySupport" | "debuffedBySupport" | "buffedByIdentity" | "buffedByHat", number>>;
type RawEntity = { name?: unknown; entityType?: unknown; class?: unknown; spec?: unknown; damageStats?: RawStats };
const BUFF_FIELDS = ["buffedBySupport", "debuffedBySupport", "buffedByIdentity", "buffedByHat"] as const;

/** Share of `players`' damage that had each support buff up (AP, Brand, Identity, T). */
function buffShares(players: RawEntity[]): number[] | undefined {
  const dealt = players.reduce((n, p) => n + (Number(p.damageStats?.damageDealt) || 0), 0);
  if (!(dealt > 0)) return undefined;
  return BUFF_FIELDS.map((f) => players.reduce((n, p) => n + (Number(p.damageStats?.[f]) || 0), 0) / dealt);
}

/**
 * Reads only what is asked for from SvelteKit's flat devalue array. A log page is ~0.5-1 MB, almost all of it skill
 * breakdowns; hydrating all of it costs more CPU than a free-plan Worker gets, so walk just the needed paths.
 */
function devalueReader(data: unknown[]) {
  const at = (i: unknown): unknown => (typeof i === "number" && i >= 0 ? data[i] : undefined);
  /** Field `key` of the object at index `i`, as a raw (unresolved) value. */
  const field = (obj: unknown, key: string): unknown => (obj && typeof obj === "object" && !Array.isArray(obj) ? at((obj as Record<string, unknown>)[key]) : undefined);
  /** Fully resolve a small subtree (dictionaries of numbers or name lists). */
  const small = (v: unknown, depth = 0): unknown => {
    if (depth > 3) return undefined;
    if (Array.isArray(v)) return v.map((i) => small(at(i), depth + 1));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, i]) => [k, small(at(i), depth + 1)]));
    return v;
  };
  return { root: at(0), field, small, list: (v: unknown) => (Array.isArray(v) ? v.map(at) : []) };
}

/**
 * Parse a `/logs/<id>/__data.json` response into one entry per player. DPS players get their own buff uptimes;
 * supports get their party's (close to, but not always exactly, lostark.bible's own figure).
 */
export function parseLogPage(id: string, body: unknown): LogPlayer[] | { error: string } {
  const b = body as { nodes?: ({ data?: unknown[] } | null)[] };
  for (const node of b?.nodes ?? []) {
    if (!Array.isArray(node?.data)) continue;
    const r = devalueReader(node.data);
    const info = r.field(r.root, "encounterInfo");
    const enc = r.field(info, "encounter");
    const boss = r.field(enc, "currentBossName");
    if (typeof boss !== "string") continue;
    const dict = (v: unknown) => (r.small(v) ?? {}) as Record<string, number>;
    const parseInfo = dict(r.field(info, "parseInfo"));
    const normalizedInfo = dict(r.field(info, "normalizedParseInfo"));
    const contributionInfo = dict(r.field(info, "contributionParseInfo"));
    const partyInfo = (r.small(r.field(r.field(r.field(enc, "encounterDamageStats"), "misc"), "partyInfo")) ?? {}) as Record<string, unknown>;
    const players: RawEntity[] = [];
    for (const e of r.list(r.field(enc, "entityList"))) {
      if (r.field(e, "entityType") !== "PLAYER" || typeof r.field(e, "name") !== "string") continue;
      const ds = r.field(e, "damageStats");
      players.push({
        name: r.field(e, "name"),
        class: r.field(e, "class"),
        spec: r.field(e, "spec"),
        damageStats: Object.fromEntries(["damageDealt", "dps", ...BUFF_FIELDS].map((k) => [k, r.field(ds, k)])) as RawStats,
      });
    }
    const isSupport = (p: RawEntity) => (typeof p.spec === "string" && SUPPORT_SPECS.has(p.spec)) || typeof contributionInfo[p.name as string] === "number";
    const parties = Object.values(partyInfo).filter(Array.isArray) as string[][];
    const duration = r.field(enc, "duration");
    const timestamp = Number(r.field(enc, "lastCombatPacket")) || Number(r.field(enc, "fightStart")) || 0;
    return players.map((p): LogPlayer => {
      const name = p.name as string;
      const support = isSupport(p);
      const party = parties.find((names) => names.includes(name)) ?? players.map((x) => x.name as string);
      const buffs = support ? buffShares(players.filter((x) => party.includes(x.name as string) && !isSupport(x))) : undefined;
      const percentile = parseInfo[name];
      const normalized = normalizedInfo[name];
      return {
        id,
        name,
        ...(typeof p.class === "string" ? { className: p.class } : {}),
        boss,
        difficulty: String(r.field(enc, "difficulty") ?? ""),
        timestamp,
        ...(typeof p.damageStats?.dps === "number" ? { dps: p.damageStats.dps } : {}),
        ...(support ? { support: true } : {}),
        ...(buffs ? { buffs } : {}),
        ...(typeof percentile === "number" ? { percentile } : {}),
        ...(!support && typeof normalized === "number" ? { normalizedPercentile: normalized } : {}),
        ...(typeof duration === "number" ? { duration } : {}),
      };
    });
  }
  return { error: "Log not found" };
}

/**
 * Find a log in the characters' own recent logs (their last ~25 clears): small to fetch, and carries
 * lostark.bible's exact figures, support uptimes included. Returns the matching characters' entries.
 */
export async function findInCharacterLogs(region: RosterRegion, names: string[], id: string, f: typeof fetch = fetch): Promise<LogPlayer[]> {
  const results = await fetchManyLogs(region, names, f);
  return Object.entries(results).flatMap(([name, r]) => ("logs" in r ? r.logs.filter((l) => l.id === id).map((l) => ({ ...l, name })) : []));
}

/** Fetch one log from lostark.bible. */
export async function fetchLog(id: string, f: typeof fetch = fetch): Promise<LogPlayer[] | { error: string }> {
  const res = await f(`${ROSTER_ORIGIN}/logs/${encodeURIComponent(id)}/__data.json`, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)", accept: "application/json" },
  });
  if (res.status === 403) throw new Error("lostark.bible refused the request from this server");
  if (res.status === 404) return { error: "Log not found on lostark.bible" };
  if (!res.ok) return { error: `lostark.bible responded ${res.status}` };
  return parseLogPage(id, await res.json());
}
