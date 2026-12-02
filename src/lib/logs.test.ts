import { describe, expect, it } from "vitest";
import { applyClears, defaultState, addCharacter, newCharacter, progressKey, addRaid } from "./planner";
import { clearModesSince, clearsSince, describeLog, fetchLogs, gateForLog, logIdFromInput, parseLogPage, parseLogs } from "./logs";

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
    expect(applyClears(state, { c1: { serca: [0] } })).toEqual({ state, added: 0, raidsAdded: 0 });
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
          { boss: "Corvus Tul Rak", difficulty: "Hard", timestamp: 6, dps: 200, udps: 150, buffs: [0.9, 0.95, 0.8, 0.3], percentile: 0.9, normalizedPercentile: 0.8, duration: 400000 },
        ],
      }),
    );
    expect("logs" in parsed && parsed.logs).toEqual([
      { id: "Ab-1", boss: "Corvus Tul Rak", difficulty: "Hard", timestamp: 5, dps: 100, support: true, buffs: [0.9, 0.95, 0.8, 0.3] },
      { boss: "Corvus Tul Rak", difficulty: "Hard", timestamp: 6, dps: 200, percentile: 0.9, normalizedPercentile: 0.8, duration: 400000 },
    ]);
  });

  it("names the raid and gate", () => {
    expect(describeLog({ boss: "Corvus Tul Rak", difficulty: "Hard" })).toEqual({ raid: "Serca", gate: 2 });
    expect(describeLog({ boss: "Death Incarnate Kazeros", difficulty: "Extreme Normal" })).toEqual({ raid: "Kazeros Extreme" });
    expect(describeLog({ boss: "Valtan", difficulty: "Normal" })).toEqual({ raid: "Valtan" });
  });
});

describe("pasted log links", () => {
  it("reads the log id from a link", () => {
    expect(logIdFromInput("https://lostark.bible/logs/KjaMZ0t")).toBe("KjaMZ0t");
    expect(logIdFromInput("  lostark.bible/logs/l2FNleu?tab=dmg ")).toBe("l2FNleu");
    expect(logIdFromInput("KjaMZ0t")).toBe("KjaMZ0t");
    expect(logIdFromInput("https://example.com/whatever")).toBeNull();
  });

  it("turns a log page into one entry per player, with party buff uptimes for supports", () => {
    const stats = (dealt: number, dps: number, ap: number) => ({ damageDealt: dealt, dps, buffedBySupport: ap, debuffedBySupport: dealt, buffedByIdentity: 0, buffedByHat: 0 });
    const body = {
      type: "data",
      nodes: [
        { type: "data", data: [{ userData: -1 }] },
        {
          type: "data",
          data: encode({
            encounterInfo: {
              parseInfo: { Dps: 0.9, Sup: 0.5 },
              normalizedParseInfo: { Dps: 0.8 },
              contributionParseInfo: { Sup: 0.6 },
              encounter: {
                currentBossName: "Corvus Tul Rak",
                difficulty: "Hard",
                duration: 300000,
                lastCombatPacket: 1000,
                encounterDamageStats: { misc: { partyInfo: { 0: ["Dps", "Sup"], 1: ["Other"] } } },
                entityList: [
                  { name: "Corvus Tul Rak", entityType: "BOSS", damageStats: stats(1, 1, 0) },
                  { name: "Dps", entityType: "PLAYER", class: "Slayer", spec: "Predator", damageStats: stats(100, 50, 90) },
                  { name: "Sup", entityType: "PLAYER", class: "Bard", spec: "Desperate Salvation", damageStats: stats(5, 2, 0) },
                  { name: "Other", entityType: "PLAYER", class: "Slayer", spec: "Predator", damageStats: stats(100, 40, 10) },
                ],
              },
            },
          }),
        },
      ],
    };
    const players = parseLogPage("abc1", body);
    expect(Array.isArray(players) && players.map((p) => p.name)).toEqual(["Dps", "Sup", "Other"]);
    expect(Array.isArray(players) && players[0]).toEqual({
      id: "abc1", name: "Dps", className: "Slayer", boss: "Corvus Tul Rak", difficulty: "Hard", timestamp: 1000, dps: 50, percentile: 0.9, normalizedPercentile: 0.8, duration: 300000,
    });
    // The support's uptimes come from its own party's DPS ("Dps"), not the other party.
    expect(Array.isArray(players) && players[1]).toMatchObject({ name: "Sup", support: true, buffs: [0.9, 1, 0, 0], percentile: 0.5 });
    expect(parseLogPage("x", { nodes: [] })).toEqual({ error: "Log not found" });
  });
});
