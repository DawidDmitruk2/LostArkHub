import { describe, expect, it } from "vitest";
import { applyClears, defaultState, addCharacter, newCharacter, progressKey, addRaid } from "./planner";
import { clearModesSince, clearsSince, describeLog, fetchLogs, fetchManyLogs, gateForLog, parseLogs, raidGateLabel, rosterClears } from "./logs";

/** SvelteKit devalue encoding: every value lives in a flat array and objects point at indexes. */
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

const page = (root: unknown) => ({ type: "data", nodes: [{ type: "data", data: [{ userData: -1 }] }, { type: "data", data: encode({ header: {} }) }, { type: "data", data: encode(root) }] });

const T0 = 1_795_000_000_000;
const sample = page({
  logsEnabled: true,
  isPublic: true,
  logs: [
    { id: "a", boss: "Witch of Agony, Serca", difficulty: "Nightmare", timestamp: T0 + 10 },
    { id: "b", boss: "Corvus Tul Rak", difficulty: "Nightmare", timestamp: T0 - 10 },
    { id: "c", boss: "Flash of Punishment", difficulty: "Extreme Hard", timestamp: T0 + 20 },
    { id: "d", boss: "Phaetus An Kragma", difficulty: "Hard", timestamp: T0 + 30 },
    { id: "e", boss: "Some Guardian", difficulty: "Normal", timestamp: T0 + 40 },
  ],
});

describe("lostark.bible logs", () => {
  it("parses the logs page data", () => {
    const parsed = parseLogs(sample);
    expect("logs" in parsed && parsed.logs).toHaveLength(5);
    expect("logs" in parsed && parsed.logs[0]).toEqual({ id: "a", boss: "Witch of Agony, Serca", difficulty: "Nightmare", timestamp: T0 + 10 });
    expect(parseLogs(page({ logsEnabled: true, isPublic: false, logs: [] }))).toEqual({ error: "Logs are private" });
    expect(parseLogs({ type: "redirect", location: "/character/NA/Foo" })).toEqual({ redirect: "/character/NA/Foo" });
  });

  it("maps bosses to raid gates, with Extreme difficulties going to the Extreme raid", () => {
    expect(gateForLog({ boss: "Corvus Tul Rak", difficulty: "Hard" })).toEqual({ raidId: "serca", gate: 1 });
    expect(gateForLog({ boss: "Archbishop Arcenos", difficulty: "Level 3" })).toEqual({ raidId: "cathedral", gate: 0 });
    expect(gateForLog({ boss: "Mordum's Hammer", difficulty: "Hard" })).toEqual({ raidId: "mordum", gate: 2 });
    expect(gateForLog({ boss: "Flash of Punishment", difficulty: "Extreme Hard" })).toEqual({ raidId: "mordum-extreme", gate: 0 });
    expect(gateForLog({ boss: "Death Incarnate Kazeros", difficulty: "Extreme Normal" })).toEqual({ raidId: "kazeros-extreme", gate: 0 });
    expect(gateForLog({ boss: "Armoche, Sentinel of the Abyss", difficulty: "Extreme Hard" })).toBeNull();
    expect(gateForLog({ boss: "Valtan", difficulty: "Normal" })).toBeNull();
  });

  it("only counts clears since the reset", () => {
    const parsed = parseLogs(sample);
    const logs = "logs" in parsed ? parsed.logs : [];
    expect(clearsSince(logs, T0)).toEqual({ serca: [0], "mordum-extreme": [0], belgardin: [1] });
  });

  it("follows name redirects and reports blocked servers", async () => {
    const seen: string[] = [];
    const f = (async (url: string) => {
      seen.push(url);
      if (url.includes("/foo/")) return Response.json({ type: "redirect", location: "/character/NA/Foo/logs" });
      return Response.json(sample);
    }) as typeof fetch;
    const res = await fetchLogs("NA", "foo", f);
    expect("logs" in res && res.logs).toHaveLength(5);
    expect(seen).toEqual(["https://lostark.bible/character/NA/foo/logs/__data.json", "https://lostark.bible/character/NA/Foo/logs/__data.json"]);

    const blocked = (async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
    await expect(fetchLogs("NA", "foo", blocked)).rejects.toThrow(/refused/);
  });
});

describe("applyClears", () => {
  it("ticks gates, adds cleared raids missing from the list (without gold past 3) and never unticks", () => {
    let s = addCharacter(defaultState({ daily: 1, weekly: 1 }), newCharacter("c1", "Main", { ilvl: 1740 }));
    s = addRaid(s, "c1", { raidId: "mordum-extreme", mode: 1 });
    s = { ...s, done: { [progressKey("c1", "serca")]: [1] } };
    const before = s.characters[0].raids.map((r) => r.raidId);
    const { state, added, raidsAdded } = applyClears(s, { c1: { serca: [0, 1], "mordum-extreme": [0], belgardin: [0, 1] } }, { c1: { belgardin: "Normal" } });
    expect(added).toBe(4);
    expect(raidsAdded).toBe(1);
    expect(state.done[progressKey("c1", "serca")]).toEqual([0, 1]);
    expect(state.done[progressKey("c1", "mordum-extreme")]).toEqual([0]);
    expect(state.done[progressKey("c1", "belgardin")]).toEqual([0, 1]);
    const belg = state.characters[0].raids.find((r) => r.raidId === "belgardin");
    expect(belg).toEqual({ raidId: "belgardin", mode: 0, gold: false });
    expect(state.characters[0].raids.map((r) => r.raidId)).toEqual(expect.arrayContaining(before));
    expect(applyClears(state, { c1: { serca: [0] } })).toEqual({ state, added: 0, raidsAdded: 0, modesFixed: 0 });
  });

  it("ticks a fresh Extreme Hard clear and switches a listed raid to the logged difficulty", () => {
    let s = addCharacter(defaultState({ daily: 1, weekly: 1 }), newCharacter("c1", "Lightsóut", { ilvl: 1781 }));
    s = addRaid(s, "c1", { raidId: "mordum-extreme", mode: 0 });
    const since = Date.UTC(2026, 11, 9, 10);
    const results = { "Lightsóut": { logs: [{ boss: "Flash of Punishment", difficulty: "Extreme Hard", timestamp: Date.UTC(2026, 11, 9, 18, 37) }] } };
    const { clears, modes } = rosterClears(s, results, since);
    const { state, added, modesFixed } = applyClears(s, clears, modes);
    expect(added).toBe(1);
    expect(modesFixed).toBe(1);
    expect(state.done[progressKey("c1", "mordum-extreme")]).toEqual([0]);
    expect(state.characters[0].raids.find((r) => r.raidId === "mordum-extreme")?.mode).toBe(1);
  });

  it("uses the logged difficulty for added raids", () => {
    const s = addCharacter(defaultState({ daily: 1, weekly: 1 }), { ...newCharacter("c1", "Alt", {}), raids: [] });
    const { state } = applyClears(s, { c1: { serca: [0] } }, { c1: { serca: "Nightmare" } });
    expect(state.characters[0].raids).toEqual([{ raidId: "serca", mode: 2 }]);
  });
});

describe("clearModesSince", () => {
  it("keeps the latest clear's difficulty per raid", () => {
    const logs = [
      { boss: "Witch of Agony, Serca", difficulty: "Hard", timestamp: 10 },
      { boss: "Corvus Tul Rak", difficulty: "Nightmare", timestamp: 20 },
      { boss: "Archbishop Arcenos", difficulty: "Level 2", timestamp: 1 },
    ];
    expect(clearModesSince(logs, 5)).toEqual({ serca: "Nightmare" });
  });
});

describe("log details", () => {
  it("keeps DPS, and support buff uptimes for supports", () => {
    const parsed = parseLogs(
      page({
        logsEnabled: true,
        isPublic: true,
        logs: [
          { id: "Ab-1", boss: "Corvus Tul Rak", difficulty: "Hard", timestamp: 5, dps: 100, bdps: 900, rContribution: 0.5, buffs: [0.9, 0.95, 0.8, 0.3] },
          { boss: "Corvus Tul Rak", difficulty: "Hard", timestamp: 6, dps: 200, udps: 150, isDead: true, buffs: [0.9, 0.95, 0.8, 0.3], percentile: 0.9, normalizedPercentile: 0.8, duration: 400000 },
        ],
      }),
    );
    expect("logs" in parsed && parsed.logs).toEqual([
      { id: "Ab-1", boss: "Corvus Tul Rak", difficulty: "Hard", timestamp: 5, dps: 100, support: true, buffs: [0.9, 0.95, 0.8, 0.3] },
      { boss: "Corvus Tul Rak", difficulty: "Hard", timestamp: 6, dps: 200, percentile: 0.9, normalizedPercentile: 0.8, duration: 400000, dead: true },
    ]);
  });

  it("names the raid and gate", () => {
    expect(describeLog({ boss: "Corvus Tul Rak", difficulty: "Hard" })).toEqual({ raid: "Serca", gate: 2 });
    expect(describeLog({ boss: "Death Incarnate Kazeros", difficulty: "Extreme Normal" })).toEqual({ raid: "Kazeros Extreme" });
    expect(describeLog({ boss: "Valtan", difficulty: "Normal" })).toBeNull();
    expect(raidGateLabel({ boss: "Death Incarnate Kazeros", difficulty: "Hard" })).toBe("Kazeros G2");
    expect(raidGateLabel({ boss: "Death Incarnate Kazeros", difficulty: "Extreme Normal" })).toBe("Kazeros Extreme");
    expect(raidGateLabel({ boss: "Valtan", difficulty: "Normal" })).toBeNull();
  });

  it("turns the roster's logs into planner clears since the reset", () => {
    const chars = { characters: [newCharacter("c1", "Mira"), newCharacter("c2", "Hidden"), newCharacter("c3", "Gone")] };
    const out = rosterClears(
      chars,
      {
        mira: { logs: [{ boss: "Corvus Tul Rak", difficulty: "Hard", timestamp: 20 }, { boss: "Witch of Agony, Serca", difficulty: "Hard", timestamp: 5 }] },
        Hidden: { error: "Logs are private" },
      },
      10,
    );
    expect(out.clears).toEqual({ c1: { serca: [1] } });
    expect(out.modes).toEqual({ c1: { serca: "Hard" } });
    expect(out.hidden).toEqual(["Hidden"]);
    expect(out.misses).toEqual(["Gone"]);
    expect(out.withLogs).toBe(1);
  });
});

describe("slow lostark.bible", () => {
  it("gives up on a character that takes too long instead of waiting forever", async () => {
    const slow = ((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("timed out"), { name: "TimeoutError" })));
        // Stand in for AbortSignal.timeout firing.
        setTimeout(() => (init?.signal as AbortSignal & { _fire?: () => void })?._fire?.(), 0);
      })) as unknown as typeof fetch;
    const realTimeout = AbortSignal.timeout;
    AbortSignal.timeout = () => {
      const c = new AbortController();
      const s = c.signal as AbortSignal & { _fire?: () => void };
      s._fire = () => c.abort();
      return s;
    };
    try {
      const out = await fetchManyLogs("NA", ["Slowpoke"], slow);
      expect(out).toEqual({ Slowpoke: { error: "lostark.bible took too long to answer" } });
    } finally {
      AbortSignal.timeout = realTimeout;
    }
  });
});
