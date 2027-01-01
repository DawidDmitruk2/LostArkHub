import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addActivity,
  addCharacter,
  addRaid,
  defaultState,
  importCharacters,
  refreshCharacters,
  regionOf,
  setDefaultRegion,
  editRaids,
  loadPlanner,
  moveActivity,
  newCharacter,
  pickRaids,
  progressKey,
  raidCleared,
  removeActivity,
  removeCharacter,
  removeRaid,
  rollover,
  characterGold,
  rosterGold,
  setRaidGold,
  toggleAll,
  toggleGate,
  type PlannerState,
} from "./planner";
import { modeGold, modesInOrder, raidById } from "../data/plannerRaids";

const P = { daily: 1, weekly: 1 };
const withChar = (ilvl = 1730): PlannerState => addCharacter(defaultState(P), newCharacter("c1", "Main", { ilvl }));

describe("pickRaids", () => {
  it("picks the three newest raids the item level can enter, at the highest difficulty", () => {
    expect(pickRaids(1730)).toEqual([
      { raidId: "kazeros", mode: 1 },
      { raidId: "cathedral", mode: 1 },
      { raidId: "serca", mode: 1 },
    ]);
    expect(pickRaids(1780).map((r) => r.raidId)).toEqual(["cathedral", "serca", "belgardin"]);
    expect(pickRaids(1680)).toEqual([{ raidId: "mordum", mode: 0 }]);
    expect(pickRaids(undefined)).toEqual([]);
  });

  it("never auto-picks Extreme raids", () => {
    expect(pickRaids(1800).some((r) => r.raidId.includes("extreme"))).toBe(false);
  });
});

describe("planner", () => {
  it("toggles single gates and whole items", () => {
    let s = withChar();
    s = toggleGate(s, "c1", "serca", 1);
    expect(s.done[progressKey("c1", "serca")]).toEqual([0, 1]);
    // G1 with G2 also cleared: only G2 unticks. Clicking G1 again then unticks G1.
    s = toggleGate(s, "c1", "serca", 0);
    expect(s.done[progressKey("c1", "serca")]).toEqual([0]);
    s = toggleGate(s, "c1", "serca", 0);
    expect(s.done[progressKey("c1", "serca")]).toEqual([]);
    s = toggleGate(s, "c1", "serca", 0);
    expect(s.done[progressKey("c1", "serca")]).toEqual([0]);
    s = toggleGate(s, "c1", "serca", 1);
    expect(s.done[progressKey("c1", "serca")]).toEqual([0, 1]);
    s = toggleGate(s, "c1", "serca", 1);
    expect(s.done[progressKey("c1", "serca")]).toEqual([0]);
    s = toggleGate(s, "c1", "serca", 1);
    s = toggleAll(s, "c1", "serca", 2);
    expect(s.done[progressKey("c1", "serca")]).toEqual([]);
    s = toggleAll(s, "c1", "serca", 2);
    expect(s.done[progressKey("c1", "serca")]).toEqual([0, 1]);
  });

  it("activities have optional gates", () => {
    let s = addActivity(withChar(), "c1", { name: " Chaos ", reset: "daily" }, "a1");
    s = addActivity(s, "c1", { name: "Guardian", gates: 3, reset: "weekly" }, "a2");
    expect(s.characters[0].extras).toEqual([
      { id: "a1", name: "Chaos", reset: "daily" },
      { id: "a2", name: "Guardian", gates: 3, reset: "weekly" },
    ]);
    s = toggleGate(s, "c1", "a1", 0);
    s = removeActivity(s, "c1", "a1");
    expect(s.characters[0].extras.map((a) => a.id)).toEqual(["a2"]);
    expect(s.done[progressKey("c1", "a1")]).toBeUndefined();
  });

  it("weekly rollover clears raids but keeps daily activities, and vice versa", () => {
    let s = addActivity(withChar(), "c1", { name: "Chaos", reset: "daily" }, "chaos");
    s = toggleGate(s, "c1", "serca", 0);
    s = toggleGate(s, "c1", "chaos", 0);
    const w = rollover(s, { daily: 1, weekly: 2 });
    expect(w.done[progressKey("c1", "serca")]).toBeUndefined();
    expect(w.done[progressKey("c1", "chaos")]).toEqual([0]);
    const d = rollover(s, { daily: 2, weekly: 1 });
    expect(d.done[progressKey("c1", "serca")]).toEqual([0]);
    expect(d.done[progressKey("c1", "chaos")]).toBeUndefined();
    expect(rollover(s, P)).toBe(s);
  });

  it("a reset keeps every raid, difficulty, gold setting and activity; only the ticks clear", () => {
    let s = addActivity(withChar(), "c1", { name: "Guardian", gates: 3, reset: "weekly" }, "g1");
    s = setRaidGold(s, "c1", "serca", false);
    s = toggleAll(s, "c1", "serca", 2);
    s = toggleGate(s, "c1", "g1", 1);
    const after = rollover(s, { daily: 5, weekly: 5 });
    expect(after.characters).toEqual(s.characters);
    expect(after.done).toEqual({});
  });

  it("edits several raids at once, in release order, keeping progress of raids that stay", () => {
    let s = toggleGate(withChar(), "c1", "serca", 0);
    s = toggleGate(s, "c1", "kazeros", 0);
    s = editRaids(s, "c1", { serca: 0, kazeros: null, belgardin: 1, mordum: 0 });
    // Kazeros' gold spot goes to the newest raid added; Mordum is a fourth raid, so it pays none.
    expect(s.characters[0].raids).toEqual([
      { raidId: "mordum", mode: 0, gold: false },
      expect.objectContaining({ raidId: "cathedral" }),
      { raidId: "serca", mode: 0 },
      { raidId: "belgardin", mode: 1 },
    ]);
    expect(s.done[progressKey("c1", "serca")]).toEqual([0]);
    expect(s.done[progressKey("c1", "kazeros")]).toBeUndefined();
  });

  it("a difficulty change keeps the raid's gold setting", () => {
    const s = editRaids(setRaidGold(withChar(), "c1", "serca", false), "c1", { serca: 0 });
    expect(s.characters[0].raids.find((r) => r.raidId === "serca")).toEqual({ raidId: "serca", mode: 0, gold: false });
  });

  it("puts saved raids that are out of order back in release order", () => {
    const s = withChar();
    const mixed = { ...s, characters: s.characters.map((c) => ({ ...c, raids: [...c.raids].reverse() })) };
    expect(loadPlanner(mixed)).toEqual(s);
  });

  it("adds and removes raids in release order", () => {
    let s = removeRaid(withChar(), "c1", "kazeros");
    s = addRaid(s, "c1", { raidId: "mordum", mode: 1 });
    expect(s.characters[0].raids.map((r) => r.raidId)).toEqual(["mordum", "cathedral", "serca"]);
  });

  it("removes characters with their progress", () => {
    let s = toggleGate(withChar(), "c1", "serca", 0);
    s = removeCharacter(s, "c1");
    expect(s.characters).toEqual([]);
    expect(s.done).toEqual({});
  });
});

describe("moveActivity", () => {
  it("moves custom activities and ignores unknown ids", () => {
    let s = withChar();
    for (const id of ["a", "b", "c"]) s = addActivity(s, "c1", { name: id, reset: "daily" }, id);
    expect(moveActivity(s, "c1", "a", "c").characters[0].extras.map((a) => a.id)).toEqual(["b", "c", "a"]);
    expect(moveActivity(s, "c1", "a", "serca")).toEqual(s);
  });
});

describe("importCharacters", () => {
  let n = 0;
  const id = () => `id${++n}`;

  it("adds new characters with raids picked by item level", () => {
    const s = importCharacters(defaultState(P), [{ name: "Alt", className: "Bard", ilvl: 1730.8 }], id);
    expect(s.characters[0]).toMatchObject({ name: "Alt", className: "Bard", ilvl: 1730 });
    expect(s.characters[0].raids.map((r) => r.raidId)).toEqual(["kazeros", "cathedral", "serca"]);
  });

  it("refreshes existing characters instead of duplicating them", () => {
    const s = importCharacters(withChar(), [{ name: "main", className: "Gunslinger", ilvl: 1805 }], id);
    expect(s.characters).toHaveLength(1);
    expect(s.characters[0]).toMatchObject({ id: "c1", className: "Gunslinger", ilvl: 1805 });
    expect(s.characters[0].raids.map((r) => r.raidId)).toEqual(["kazeros", "cathedral", "serca"]);
  });

  it("stores the region on new and refreshed characters", () => {
    const s = importCharacters(withChar(), [{ name: "main", className: "Bard", ilvl: 1740 }, { name: "Euro", className: "Bard", ilvl: 1740 }], id, "CE");
    expect(s.characters.map((c) => c.region)).toEqual(["CE", "CE"]);
  });
});

describe("regions", () => {
  it("reads a character's own region, else the planner default, else NA", () => {
    expect(regionOf({}, {})).toBe("NA");
    expect(regionOf({ region: "CE" }, {})).toBe("CE");
    expect(regionOf({ region: "CE" }, { region: "NA" })).toBe("NA");
  });

  it("changing the default region keeps older characters on the region they had", () => {
    const old = { ...withChar(), region: "NA" as const };
    const s = setDefaultRegion(old, "CE");
    expect(s.region).toBe("CE");
    expect(regionOf(s, s.characters[0])).toBe("NA");
  });
});

describe("loadPlanner", () => {
  it("accepts v2 and rejects junk", () => {
    const s = withChar();
    expect(loadPlanner(s)).toBe(s);
    expect(loadPlanner(null)).toBeNull();
    expect(loadPlanner({ version: 3 })).toBeNull();
  });

  it("upgrades v1 shared activities into per-character raids and extras", () => {
    const v1 = {
      version: 1,
      characters: [{ id: "main", name: "Main" }, { id: "alt", name: "Alt", ilvl: 1735 }],
      activeId: "main",
      activities: [
        { id: "belgardin", name: "Belgardin", gates: 2, reset: "weekly" },
        { id: "serca", name: "Serca", gates: 2, reset: "weekly" },
        { id: "x", name: "Chaos", gates: 1, reset: "daily" },
      ],
      done: { "main:serca": [0] },
      periods: P,
    };
    const s = loadPlanner(v1)!;
    expect(s.version).toBe(2);
    expect(s.characters[0].raids.map((r) => r.raidId)).toEqual(["serca", "belgardin"]);
    expect(s.characters[0].extras).toEqual([{ id: "x", name: "Chaos", reset: "daily" }]);
    expect(s.characters[1].raids.find((r) => r.raidId === "serca")).toEqual({ raidId: "serca", mode: 1 });
    expect(s.done["main:serca"]).toEqual([0]);
  });
});

describe("gold", () => {
  it("counts gold per gate, split into bound and unbound, only for gold raids", () => {
    // At 1740 the three newest raids it can enter are Kazeros, Cathedral and Serca.
    let s = withChar(1740);
    const char = () => s.characters[0];
    expect(char().raids.map((r) => r.raidId)).toEqual(["kazeros", "cathedral", "serca"]);
    const full = characterGold(s, char());
    // Kazeros HM 48,000 unbound + Cathedral L2 40,000 bound + Serca NM 54,000 unbound.
    expect(full.available).toEqual({ bound: 40000, unbound: 102000 });
    expect(full.gained).toEqual({ bound: 0, unbound: 0 });

    s = toggleGate(s, "c1", "serca", 0);
    // Ticking Cathedral G2 ticks G1 too: 16,000 + 24,000 bound.
    s = toggleGate(s, "c1", "cathedral", 1);
    expect(characterGold(s, char()).gained).toEqual({ bound: 40000, unbound: 21000 });

    s = setRaidGold(s, "c1", "serca", false);
    expect(characterGold(s, char()).available).toEqual({ bound: 40000, unbound: 48000 });
    expect(rosterGold(s).gained).toEqual({ bound: 40000, unbound: 0 });
  });

  it("allows only 3 gold raids; a 4th raid is added without gold", () => {
    let s = withChar(1740);
    s = addRaid(s, "c1", { raidId: "armoche", mode: 1 });
    expect(s.characters[0].raids.find((r) => r.raidId === "armoche")?.gold).toBe(false);
    expect(setRaidGold(s, "c1", "armoche", true)).toEqual(s);
    s = setRaidGold(s, "c1", "kazeros", false);
    s = setRaidGold(s, "c1", "armoche", true);
    expect(s.characters[0].raids.find((r) => r.raidId === "armoche")?.gold).toBeUndefined();
    // Extreme raids pay on top of the 3.
    s = addRaid(s, "c1", { raidId: "kazeros-extreme", mode: 0 });
    expect(s.characters[0].raids.find((r) => r.raidId === "kazeros-extreme")?.gold).toBeUndefined();
  });
});

describe("solo / matching modes", () => {
  it("are never picked automatically and sit after the regular modes", async () => {
    const { PART1_PLANNER_RAIDS, modesInOrder } = await import("../data/plannerRaids");
    for (const r of PART1_PLANNER_RAIDS) {
      const firstSolo = r.modes.findIndex((m) => m.solo);
      if (firstSolo >= 0) expect(r.modes.slice(firstSolo).every((m) => m.solo)).toBe(true);
      if (firstSolo >= 0) expect(modesInOrder(r)[0].mode.solo).toBe(true);
    }
    // 1710 qualifies for Serca Normal and Matching alike; the regular Normal (index 0) is picked.
    expect(pickRaids(1710)).toEqual([
      { raidId: "kazeros", mode: 0 },
      { raidId: "cathedral", mode: 0 },
      { raidId: "serca", mode: 0 },
    ]);
  });

  it("pay like Normal with half of it bound", async () => {
    const { raidById, modeGold } = await import("../data/plannerRaids");
    expect(modeGold(raidById("serca")!.modes[3])).toEqual({ bound: 16000, unbound: 16000 });
    expect(modeGold(raidById("mordum")!.modes[2])).toEqual({ bound: 10500, unbound: 10500 });
    expect(modeGold(raidById("cathedral")!.modes[0])).toEqual({ bound: 30000, unbound: 0 });
    expect(modeGold(raidById("kazeros")!.modes[1])).toEqual({ bound: 0, unbound: 48000 });
  });
});

describe("support / DPS role", () => {
  it("only support-capable classes can switch; combat power follows the role", async () => {
    const { canSwitchRole, roleOf, combatPowerFor } = await import("./planner");
    expect(canSwitchRole("Bard")).toBe(true);
    expect(canSwitchRole("Deadeye")).toBe(false);
    const bard = { className: "Bard", combatPower: { score: 3758.78 }, cpByRole: { dps: 3758.78, support: 1812.72 } };
    expect(roleOf(bard)).toBe("dps"); // the roster score was a DPS one
    expect(combatPowerFor({ ...bard, role: "support" as const })).toEqual({ score: 1812.72, support: true, estimate: true });
    // A support with only a DPS score known shows nothing rather than the wrong number.
    expect(combatPowerFor({ className: "Paladin", role: "support" as const, combatPower: { score: 4000 } })).toBeNull();
    // A role-switching DPS keeps the roster's "estimated" flag.
    const valk = { className: "Valkyrie", role: "dps" as const, combatPower: { score: 4305.02, estimate: true }, cpByRole: { dps: 4305.02 } };
    expect(combatPowerFor(valk)).toEqual({ score: 4305.02, estimate: true });
    // DPS classes always use their score.
    expect(combatPowerFor({ className: "Deadeye", combatPower: { score: 4575 } })).toEqual({ score: 4575 });
    let s = addCharacter(defaultState(P), newCharacter("b1", "Bardy", { className: "Bard", ilvl: 1745 }));
    expect(roleOf(s.characters[0])).toBe("support");
    // The role follows what the lookup saw last.
    s = refreshCharacters(s, [{ name: s.characters[0].name, className: "Bard", ilvl: 1700, role: "dps" }], "NA");
    expect(roleOf(s.characters[0])).toBe("dps");
  });
});

describe("refreshCharacters", () => {
  it("updates item level and combat power of characters on that region, without touching raids or adding anyone", () => {
    const s = withChar();
    const next = refreshCharacters(
      s,
      [
        { name: "main", className: "Bard", ilvl: 1745.5, combatPower: { score: 2100, support: true } },
        { name: "Other", className: "Berserker", ilvl: 1700 },
      ],
      "NA",
    );
    expect(next.characters).toHaveLength(1);
    expect(next.characters[0]).toMatchObject({ name: "Main", className: "Bard", ilvl: 1745, combatPower: { score: 2100, support: true } });
    expect(next.characters[0].raids).toEqual(s.characters[0].raids);
  });

  it("ignores other regions and returns the same state when nothing changed", () => {
    const s = withChar();
    expect(refreshCharacters(s, [{ name: "Main", className: "Bard", ilvl: 1800 }], "CE")).toBe(s);
    expect(refreshCharacters(s, [{ name: "Main", className: "", ilvl: 1730 }], "NA")).toBe(s);
  });
});

describe("raidCleared", () => {
  it("counts a raid only when every gate is ticked", () => {
    let s = addCharacter(defaultState({ daily: 1, weekly: 1 }), newCharacter("c1", "Main", { ilvl: 1740 }));
    s = addRaid(s, "c1", { raidId: "kazeros", mode: 0 });
    expect(raidCleared(s, "c1", "kazeros")).toBe(false);
    s = { ...s, done: { [progressKey("c1", "kazeros")]: [1] } };
    expect(raidCleared(s, "c1", "kazeros")).toBe(false);
    s = { ...s, done: { [progressKey("c1", "kazeros")]: [1, 1, 5] } };
    expect(raidCleared(s, "c1", "kazeros")).toBe(false);
    s = { ...s, done: { [progressKey("c1", "kazeros")]: [0, 1] } };
    expect(raidCleared(s, "c1", "kazeros")).toBe(true);
  });
});

describe("Part 2", () => {
  const before = Date.UTC(2027, 0, 17, 23, 59);
  const live = Date.UTC(2027, 0, 18);
  const names = (s: PlannerState, i = 0) => s.characters[i].raids.map((r) => `${r.raidId} ${raidById(r.raidId)!.modes[r.mode].label}`);
  beforeEach(() => void vi.setSystemTime(live));
  afterEach(() => void vi.setSystemTime(Date.UTC(2027, 0, 2)));

  it("picks raids by Part 1 item levels until the maintenance, then 2 raids by the new ones", () => {
    vi.setSystemTime(before);
    expect(names(withChar(1765))).toEqual(["cathedral Level 3", "serca Nightmare", "belgardin Normal"]);
    vi.setSystemTime(live);
    expect(names(withChar(1700))).toEqual(["cathedral Normal", "serca Normal"]);
    expect(names(withChar(1740))).toEqual(["serca Master", "belgardin Hard"]);
    expect(names(withChar(1765))).toEqual(["serca Nightmare", "belgardin Master"]);
    expect(names(withChar(1790))).toEqual(["serca Nightmare", "belgardin Nightmare"]);
    expect(pickRaids(1699)).toEqual([]);
  });

  it("offers each difficulty once, easiest first, with the official gold", () => {
    const serca = raidById("serca")!;
    expect(modesInOrder(serca).map(({ mode }) => `${mode.label} ${mode.ilvl}`)).toEqual(["Normal 1700", "Hard 1715", "Master 1740", "Nightmare 1765"]);
    expect(modeGold(serca.modes[4])).toEqual({ bound: 25000, unbound: 25000 });
    expect(modeGold(raidById("belgardin")!.modes[4])).toEqual({ bound: 15500, unbound: 46500 });
    expect(modeGold(raidById("cathedral")!.modes[2])).toEqual({ bound: 50000, unbound: 0 });
  });

  it("moves a saved Part 1 planner over once, keeping custom activities", () => {
    vi.setSystemTime(before);
    let old = addActivity(withChar(1765), "c1", { name: "Una", reset: "daily" }, "x");
    old = addCharacter(old, { ...newCharacter("c2", "NoLevel"), raids: [{ raidId: "kazeros", mode: 1 }, { raidId: "cathedral", mode: 0 }, { raidId: "serca", mode: 3 }, { raidId: "belgardin", mode: 1 }] });
    expect(loadPlanner(old)).toBe(old);
    vi.setSystemTime(live);
    const s = loadPlanner(old)!;
    expect(names(s)).toEqual(["serca Nightmare", "belgardin Master"]);
    expect(s.characters[0].extras).toEqual(old.characters[0].extras);
    expect(s.characters[1].raids).toEqual([{ raidId: "cathedral", mode: 0, gold: false }, { raidId: "serca", mode: 0 }, { raidId: "belgardin", mode: 1 }]);
    // Later hand-picked raids are left alone.
    const edited = editRaids(s, "c1", { serca: 1 });
    expect(loadPlanner(edited)).toBe(edited);
  });

  it("pays gold for 2 raids and doesn't add raids that are gone", () => {
    const s = addRaid(withChar(1765), "c1", { raidId: "cathedral", mode: 2 });
    expect(s.characters[0].raids[0]).toEqual({ raidId: "cathedral", mode: 2, gold: false });
    expect(addRaid(s, "c1", { raidId: "mordum", mode: 1 })).toBe(s);
  });
});
