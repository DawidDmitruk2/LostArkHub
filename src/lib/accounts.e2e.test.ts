/**
 * End-to-end run with 20 test accounts against a simulated lostark.bible: for each account
 * sign in → import the roster (/api/roster) → sync the planner from logs (/api/logs) → check the
 * home page's recent clears and "raids left" → save the planner to /api/data and read it back.
 * Requests go through the real Worker (routing, rate limits, handlers); only lostark.bible is faked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker, { type RateLimiter, type WorkerEnv } from "../../server/worker";
import type { KV } from "../../server/api";
import { raidById } from "../data/plannerRaids";
import { RESET_SCHEDULE } from "../data/resets";
import { fetchRosterLogs, isPartial, latestAcross, latestLogsByName, LOGS_PRIVATE, rosterClears } from "./logs";
import { applyClears, defaultState, importCharacters, loadPlanner, progressKey, raidsLeft, type PlannerState } from "./planner";
import { lastDailyReset, lastWeeklyReset } from "./resets";
import type { RosterMember, RosterRegion } from "./roster";

const ACCOUNTS = 20;
const RECENT = 10;
const NOW = Date.parse("2026-12-02T15:00:00Z");
const RESET = lastWeeklyReset(new Date(NOW), RESET_SCHEDULE).getTime();
const HOUR = 3_600_000;

/** Deterministic random numbers, so a failure reproduces. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** SvelteKit devalue encoding, as lostark.bible's __data.json uses. */
function encode(root: unknown): unknown[] {
  const out: unknown[] = [];
  const put = (v: unknown): number => {
    const i = out.length;
    out.push(null);
    if (Array.isArray(v)) out[i] = v.map(put);
    else if (v && typeof v === "object") out[i] = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)]));
    else out[i] = v;
    return i;
  };
  put(root);
  return out;
}
const dataPage = (...roots: unknown[]) => ({ type: "data", nodes: [{ type: "data", data: [{ userData: -1 }] }, ...roots.map((r) => ({ type: "data", data: encode(r) }))] });

/** The fights used, with the planner raid and gate each one should tick (written out independently of logs.ts). */
const FIGHTS = [
  { boss: "Infernas", raidId: "mordum", gate: 0, modes: ["Normal", "Hard"] },
  { boss: "Blossoming Fear, Naitreya", raidId: "mordum", gate: 1, modes: ["Normal", "Hard"] },
  { boss: "Mordum, the Abyssal Punisher", raidId: "mordum", gate: 2, modes: ["Normal", "Hard"] },
  { boss: "Brelshaza, Ember in the Ashes", raidId: "armoche", gate: 0, modes: ["Normal", "Hard"] },
  { boss: "Armoche, Sentinel of the Abyss", raidId: "armoche", gate: 1, modes: ["Normal", "Hard"] },
  { boss: "Abyss Lord Kazeros", raidId: "kazeros", gate: 0, modes: ["Normal", "Hard"] },
  { boss: "Archdemon Kazeros", raidId: "kazeros", gate: 1, modes: ["Normal", "Hard"] },
  { boss: "Witch of Agony, Serca", raidId: "serca", gate: 0, modes: ["Normal", "Hard", "Nightmare"] },
  { boss: "Corvus Tul Rak", raidId: "serca", gate: 1, modes: ["Normal", "Hard", "Nightmare"] },
  { boss: "Belgardin, Arbiter of Death", raidId: "belgardin", gate: 0, modes: ["Normal", "Hard"] },
  { boss: "Phaetus An Kragma", raidId: "belgardin", gate: 1, modes: ["Normal", "Hard"] },
  // Not tracked by the planner: shows in recent clears but ticks nothing.
  { boss: "Thaemine the Lightqueller", raidId: null, gate: -1, modes: ["Hard"] },
] as const;

const CLASSES = ["berserker", "bard", "holyknight", "holyknight_female", "devil_hunter_female", "demonic", "blade", "elemental_master", "gunslinger", "summoner"];
const SUPPORT_CLASSES = new Set(["bard", "holyknight", "holyknight_female"]);

type FakeLog = { id: string; boss: string; difficulty: string; timestamp: number; dps?: number; bdps?: number; buffs?: number[]; percentile: number; normalizedPercentile?: number; duration: number; isDead: boolean };
type FakeChar = { name: string; class: string; ilvl: number; cp: number; support: boolean; logs: FakeLog[]; logsMode: "public" | "private" | "slow" | "missing" | "redirect" };
type Account = { n: number; region: RosterRegion; lookup: string; chars: FakeChar[]; sub: string; session: string };

function makeAccount(n: number): Account {
  const r = rng(n * 7919 + 1);
  const region: RosterRegion = n % 2 ? "CE" : "NA";
  const size = 3 + (n % 7);
  const chars: FakeChar[] = Array.from({ length: size }, (_, j) => {
    const cls = CLASSES[(n + j * 3) % CLASSES.length];
    const support = SUPPORT_CLASSES.has(cls) && r() < 0.8;
    const logCount = n === 13 && j === 1 ? 0 : n === 15 ? 25 : Math.floor(r() * 26);
    const logs: FakeLog[] = Array.from({ length: logCount }, (_, k) => {
      const fight = FIGHTS[Math.floor(r() * FIGHTS.length)];
      // Spread over the last ~3 weeks, so some clears are from before this week's reset.
      const timestamp = NOW - Math.floor(r() * 21 * 24 * HOUR) - k;
      return {
        id: `a${n}c${j}l${k}`,
        boss: fight.boss,
        difficulty: fight.modes[Math.floor(r() * fight.modes.length)],
        timestamp,
        ...(support ? { bdps: 1e6, buffs: [r(), r(), r(), r()] } : { dps: Math.floor(1e8 + r() * 4e8), normalizedPercentile: r() }),
        percentile: r(),
        duration: Math.floor(120_000 + r() * 600_000),
        isDead: r() < 0.15,
      };
    });
    const logsMode: FakeChar["logsMode"] =
      n === 5 && j === 0 ? "private" : n === 7 && j === 2 ? "slow" : n === 11 && j === 1 ? "missing" : n === 9 && j === 0 ? "redirect" : "public";
    return { name: `Tst${String.fromCharCode(97 + (n % 26))}${n}x${j}`, class: cls, ilvl: 1680 + Math.floor(r() * 110), cp: 1500 + Math.floor(r() * 2500), support, logs, logsMode };
  });
  // Account 3 types its main in lower case: lostark.bible redirects to the right capitalisation.
  const lookup = n === 3 ? chars[0].name.toLowerCase() : chars[0].name;
  const sub = `test-account-${n}`;
  const session = (n.toString(16).padStart(2, "0") + "ab").repeat(16);
  return { n, region, lookup, chars, sub, session };
}

const accounts = Array.from({ length: ACCOUNTS }, (_, i) => makeAccount(i));

/** Fake lostark.bible: rosters, character pages (combat power) and logs for every test account. */
async function lostarkBible(url: URL): Promise<Response> {
  const m = url.pathname.match(/^\/character\/(NA|CE)\/([^/]+)(?:\/(roster|logs))?\/__data\.json$/);
  if (!m) return new Response("not found", { status: 404 });
  const [, region, rawName, kind] = m;
  const name = decodeURIComponent(rawName);
  const acct = accounts.find((a) => a.region === region && a.chars.some((c) => c.name.toLowerCase() === name.toLowerCase()));
  const char = acct?.chars.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (!acct || !char) return new Response("not found", { status: 404 });
  const json = (b: unknown) => Response.json(b);
  // "redirect" characters live under an upper-case name on lostark.bible's logs pages, so the logs request is redirected.
  const canonical = kind === "logs" && char.logsMode === "redirect" ? char.name.toUpperCase() : char.name;
  if (canonical !== name) return json({ type: "redirect", location: `/character/${region}/${canonical}${kind === "logs" ? "/logs" : ""}` });

  if (kind === "roster")
    return json(
      dataPage({
        roster: acct.chars.map((c) => ({ id: 1, name: c.name, class: c.class, ilvl: c.ilvl, combatPower: { id: c.support ? 2 : 1, score: c.cp }, combatPowerIsEstimate: c.support })),
      }),
    );
  if (!kind) return json(dataPage({ header: { class: char.class, ilvl: char.ilvl, combatPower: { id: char.support ? 2 : 1, score: char.cp } } }));

  // Logs
  if (char.logsMode === "missing") return new Response("not found", { status: 404 });
  if (char.logsMode === "slow") throw Object.assign(new Error("The operation timed out."), { name: "TimeoutError" });
  return json(dataPage({ header: {} }, { logsEnabled: char.logsMode !== "private", isPublic: true, logs: char.logs }));
}

/** In-memory KV and Cloudflare's per-key rate limiter with the real limits. */
function memoryKV(): KV & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return { store, get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) };
}
function limiter(perMinute: number): RateLimiter & { hits: Map<string, number> } {
  const hits = new Map<string, number>();
  return {
    hits,
    limit: async ({ key }) => {
      const n = (hits.get(key) ?? 0) + 1;
      hits.set(key, n);
      return { success: n <= perMinute };
    },
  };
}

const ORIGIN = "https://hub.test";
let env: WorkerEnv & { LAH_KV: ReturnType<typeof memoryKV> };
let currentAccount: Account;
const upstreamCalls: string[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  upstreamCalls.length = 0;
  env = {
    ASSETS: { fetch: async () => new Response("asset") },
    LAH_KV: memoryKV(),
    GOOGLE_CLIENT_ID: "test-client",
    WRITE_LIMITER: limiter(30),
    LOOKUP_LIMITER: limiter(20),
  };
  // The browser's fetch: /api/* goes to the Worker (as the account's own IP and session), lostark.bible to the fake.
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = input instanceof Request ? input.url : String(input);
    if (raw.startsWith("/")) {
      const headers = new Headers(init?.headers);
      headers.set("cf-connecting-ip", `10.0.0.${currentAccount.n}`);
      headers.set("cookie", `lah_session=${currentAccount.session}`);
      if (init?.method && init.method !== "GET") headers.set("origin", ORIGIN);
      return worker.fetch(new Request(ORIGIN + raw, { ...init, headers }), env, { waitUntil: () => {} });
    }
    const url = new URL(raw);
    upstreamCalls.push(url.pathname);
    if (url.origin === "https://lostark.bible") return lostarkBible(url);
    throw new Error(`Unexpected request to ${url.origin}`);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function signIn(a: Account) {
  currentAccount = a;
  await env.LAH_KV.put(`session:${a.session}`, JSON.stringify({ user: { sub: a.sub, email: `${a.sub}@example.test`, name: `Test ${a.n}`, picture: "" }, created: NOW }));
  const me = (await (await fetch("/api/auth/me")).json()) as { user: { name: string } | null };
  expect(me.user?.name).toBe(`Test ${a.n}`);
}

/** Planner "Import roster": /api/roster then importCharacters. */
async function importRoster(a: Account, state: PlannerState): Promise<PlannerState> {
  const res = await fetch(`/api/roster?region=${a.region}&name=${encodeURIComponent(a.lookup)}`);
  expect(res.status).toBe(200);
  const body = (await res.json()) as { members: RosterMember[] };
  let id = 0;
  return { ...importCharacters(state, body.members, () => `${a.n}-${id++}`), region: a.region };
}

/** Gates each character should have ticked after the sync, worked out straight from the fake logs. */
function expectedTicks(a: Account) {
  const out = new Map<string, Map<string, Set<number>>>();
  for (const c of a.chars) {
    const byRaid = new Map<string, Set<number>>();
    if (c.logsMode === "public" || c.logsMode === "redirect")
      for (const l of c.logs) {
        const f = FIGHTS.find((x) => x.boss === l.boss)!;
        if (l.timestamp >= RESET && f.raidId) {
          if (!byRaid.has(f.raidId)) byRaid.set(f.raidId, new Set());
          byRaid.get(f.raidId)!.add(f.gate);
        }
      }
    out.set(c.name, byRaid);
  }
  return out;
}

describe(`${ACCOUNTS} test accounts: import roster, sync logs, recent clears`, () => {
  it("the fixture covers the edge cases", () => {
    const all = accounts.flatMap((a) => a.chars);
    expect(all.length).toBeGreaterThan(100);
    expect(all.some((c) => c.support)).toBe(true);
    expect(all.some((c) => c.logs.some((l) => l.isDead))).toBe(true);
    expect(all.some((c) => c.logs.some((l) => l.timestamp < RESET))).toBe(true);
    expect(all.some((c) => c.logs.some((l) => FIGHTS.find((f) => f.boss === l.boss)!.raidId === null))).toBe(true);
  });

  for (const a of accounts) {
    it(`account ${a.n + 1} (${a.region}, ${a.chars.length} characters)`, async () => {
      await signIn(a);

      // 1. Import the roster.
      const periods = { daily: lastDailyReset(new Date(NOW), RESET_SCHEDULE).getTime(), weekly: RESET };
      let state = await importRoster(a, defaultState(periods));
      expect(state.characters.map((c) => c.name).sort()).toEqual(a.chars.map((c) => c.name).sort());
      for (const c of state.characters) {
        const src = a.chars.find((x) => x.name === c.name)!;
        expect(c.ilvl).toBe(Math.floor(src.ilvl));
        expect(c.raids.length).toBeGreaterThan(0);
      }

      // 2. Sync with logs, the way the home page does on load.
      const payload = await fetchRosterLogs(a.region, state.characters.map((c) => c.name));
      expect(Object.keys(payload.results).sort()).toEqual(a.chars.map((c) => c.name).sort());
      const { clears, modes, misses, hidden } = rosterClears(state, payload.results, RESET);
      const before = state;
      state = applyClears(state, clears, modes).state;

      expect(hidden).toEqual(a.chars.filter((c) => c.logsMode === "private").map((c) => c.name));
      expect(misses.sort()).toEqual(a.chars.filter((c) => c.logsMode === "slow" || c.logsMode === "missing").map((c) => c.name).sort());
      for (const c of a.chars) {
        const r = payload.results[c.name];
        if (c.logsMode === "private") expect(r).toEqual({ error: LOGS_PRIVATE });
        if (c.logsMode === "slow") expect(r).toEqual({ error: "lostark.bible took too long to answer" });
        if (c.logsMode === "missing") expect(r).toEqual({ error: "Character not found on lostark.bible" });
      }
      expect(isPartial(payload.results)).toBe(a.chars.some((c) => c.logsMode === "slow"));

      // Every gate cleared since the reset is ticked, and nothing else is.
      const ticks = expectedTicks(a);
      for (const c of state.characters) {
        const want = ticks.get(c.name)!;
        for (const [raidId, gates] of want) {
          expect(c.raids.some((r) => r.raidId === raidId), `${c.name} has ${raidId} on the list`).toBe(true);
          expect(state.done[progressKey(c.id, raidId)]).toEqual([...gates].sort((x, y) => x - y));
        }
        for (const slot of c.raids)
          if (!want.has(slot.raidId)) expect(state.done[progressKey(c.id, slot.raidId)] ?? [], `${c.name} ${slot.raidId}`).toEqual([]);
      }
      // A second sync changes nothing (no extra save to the server).
      expect(applyClears(state, clears, modes).state).toBe(state);
      if ([...ticks.values()].every((m) => m.size === 0)) expect(state).toBe(before);

      // 3. "Raids left this week" matches the raids on the list with gates still open.
      const expectLeft = state.characters.reduce((n, c) => {
        const want = ticks.get(c.name)!;
        return n + c.raids.filter((s) => (want.get(s.raidId)?.size ?? 0) < raidById(s.raidId)!.gates).length;
      }, 0);
      expect(state.characters.reduce((n, c) => n + raidsLeft(state, c).length, 0)).toBe(expectLeft);

      // 4. Recent clears: each character's 10 newest logs, and the roster's 10 newest overall.
      const byName = latestLogsByName(payload.results, RECENT);
      for (const c of a.chars) {
        const shown = c.logsMode === "public" || c.logsMode === "redirect" ? c.logs : [];
        const want = [...shown].sort((x, y) => y.timestamp - x.timestamp).slice(0, RECENT).map((l) => l.id);
        expect((byName[c.name] ?? []).map((l) => l.id), c.name).toEqual(want);
        for (const l of byName[c.name] ?? []) {
          const src = c.logs.find((x) => x.id === l.id)!;
          expect(l.name).toBe(c.name);
          expect(l.dead ?? false).toBe(src.isDead);
          expect(!!l.support).toBe(c.support);
          if (c.support) expect(l.buffs).toHaveLength(4);
          else expect(l.normalizedPercentile).toBe(src.normalizedPercentile);
        }
      }
      const visible = a.chars.filter((c) => c.logsMode === "public" || c.logsMode === "redirect").flatMap((c) => c.logs);
      expect(latestAcross(byName, RECENT).map((l) => l.id)).toEqual(
        [...visible].sort((x, y) => y.timestamp - x.timestamp).slice(0, RECENT).map((l) => l.id),
      );

      // 5. The planner saves to the account and loads back the same.
      const put = await fetch("/api/data", { method: "PUT", body: JSON.stringify({ data: { planner: state } }) });
      expect(put.status).toBe(200);
      const saved = (await (await fetch("/api/data")).json()) as { data: { planner: unknown } };
      expect(loadPlanner(saved.data.planner)).toEqual(loadPlanner(state));
      expect(env.LAH_KV.store.has(`data:${a.sub}`)).toBe(true);

      // Stayed within the per-IP lookup limit: one roster and one logs request.
      expect((env.LOOKUP_LIMITER as ReturnType<typeof limiter>).hits.get(`ip:10.0.0.${a.n}`)).toBe(2);
    });
  }
});
