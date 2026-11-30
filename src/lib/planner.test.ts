import { describe, expect, it } from "vitest";
import {
  addActivity,
  addCharacter,
  defaultState,
  importCharacters,
  renameCharacter,
  isPlannerState,
  progressKey,
  removeActivity,
  removeCharacter,
  rollover,
  toggleAll,
  toggleGate,
} from "./planner";

const P = { daily: 1, weekly: 1 };

describe("planner", () => {
  it("toggles single gates", () => {
    let s = defaultState(P);
    s = toggleGate(s, "main", "serca", 1);
    s = toggleGate(s, "main", "serca", 0);
    expect(s.done[progressKey("main", "serca")]).toEqual([0, 1]);
    s = toggleGate(s, "main", "serca", 0);
    expect(s.done[progressKey("main", "serca")]).toEqual([1]);
  });

  it("toggleAll completes then clears", () => {
    let s = defaultState(P);
    const act = s.activities[0];
    s = toggleAll(s, "main", act);
    expect(s.done[progressKey("main", act.id)]).toEqual([0, 1]);
    s = toggleAll(s, "main", act);
    expect(s.done[progressKey("main", act.id)]).toEqual([]);
  });

  it("weekly rollover clears weekly progress but keeps daily", () => {
    let s = addActivity(defaultState(P), { name: "Chaos Dungeon", gates: 1, reset: "daily" }, "chaos");
    s = toggleGate(s, "main", "serca", 0);
    s = toggleGate(s, "main", "chaos", 0);
    const r = rollover(s, { daily: 1, weekly: 2 });
    expect(r.done[progressKey("main", "serca")]).toBeUndefined();
    expect(r.done[progressKey("main", "chaos")]).toEqual([0]);
    expect(r.periods.weekly).toBe(2);
  });

  it("daily rollover clears daily progress only", () => {
    let s = addActivity(defaultState(P), { name: "Chaos Dungeon", gates: 1, reset: "daily" }, "chaos");
    s = toggleGate(s, "main", "serca", 0);
    s = toggleGate(s, "main", "chaos", 0);
    const r = rollover(s, { daily: 2, weekly: 1 });
    expect(r.done[progressKey("main", "serca")]).toEqual([0]);
    expect(r.done[progressKey("main", "chaos")]).toBeUndefined();
  });

  it("rollover is a no-op within the same period", () => {
    const s = defaultState(P);
    expect(rollover(s, P)).toBe(s);
  });

  it("clamps gate count and trims names", () => {
    const s = addActivity(defaultState(P), { name: "  Kazeros  ", gates: 99, reset: "weekly" }, "k");
    expect(s.activities.at(-1)).toEqual({ id: "k", name: "Kazeros", gates: 6, reset: "weekly" });
  });

  it("removing an activity drops its progress", () => {
    let s = toggleGate(defaultState(P), "main", "serca", 0);
    s = removeActivity(s, "serca");
    expect(s.activities.find((a) => a.id === "serca")).toBeUndefined();
    expect(Object.keys(s.done)).toHaveLength(0);
  });

  it("keeps at least one character and moves the active one", () => {
    let s = addCharacter(defaultState(P), "Alt", "alt");
    expect(s.activeId).toBe("alt");
    s = toggleGate(s, "alt", "serca", 0);
    s = removeCharacter(s, "alt");
    expect(s.activeId).toBe("main");
    expect(Object.keys(s.done)).toHaveLength(0);
    expect(removeCharacter(s, "main")).toBe(s);
  });

  it("validates stored data", () => {
    expect(isPlannerState(defaultState(P))).toBe(true);
    expect(isPlannerState({})).toBe(false);
    expect(isPlannerState(null)).toBe(false);
  });
});

describe("importCharacters", () => {
  const periods = { daily: 0, weekly: 0 };
  let n = 0;
  const id = () => `id${++n}`;

  it("replaces the untouched default Main and keeps order", () => {
    const s = importCharacters(defaultState(periods), [
      { name: "Main", className: "Bard", ilvl: 1750.8 },
      { name: "Alt", className: "Slayer", ilvl: 1700 },
    ], id);
    expect(s.characters.map((c) => [c.name, c.className, c.ilvl])).toEqual([["Main", "Bard", 1750], ["Alt", "Slayer", 1700]]);
    expect(s.characters.some((c) => c.id === s.activeId)).toBe(true);
  });

  it("updates existing characters instead of duplicating them", () => {
    let s = renameCharacter(defaultState(periods), "main", "Mira");
    s = importCharacters(s, [{ name: "mira", className: "Gunslinger", ilvl: 1805 }, { name: "New", className: "Bard", ilvl: 1700 }], id);
    expect(s.characters.map((c) => c.name)).toEqual(["Mira", "New"]);
    expect(s.characters[0]).toMatchObject({ id: "main", className: "Gunslinger", ilvl: 1805 });
  });
});
