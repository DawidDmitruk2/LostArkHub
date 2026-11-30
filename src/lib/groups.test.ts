import { describe, expect, it } from "vitest";
import { isSupport, loadGroups, newGroup, parties, requiredIlvl, resize, setSlot } from "./groups";

const m = (name: string, className?: string) => ({ name, className, source: "typed" as const });

describe("raid groups", () => {
  it("creates empty slots for the size", () => {
    const g = newGroup("g", "serca", 2, 8);
    expect(g.slots).toHaveLength(8);
    expect(parties(g)).toHaveLength(2);
    expect(parties(newGroup("g", "serca", 2, 4))).toHaveLength(1);
    expect(requiredIlvl(g)).toBe(1740);
  });

  it("keeps a character in one slot only", () => {
    let g = setSlot(newGroup("g", "serca", 0, 8), 0, m("Ana", "Bard"));
    g = setSlot(g, 5, m("ana"));
    expect(g.slots[0]).toBeNull();
    expect(g.slots[5]?.name).toBe("ana");
    expect(setSlot(g, 9, m("x"))).toBe(g);
  });

  it("keeps members when shrinking if there is room", () => {
    let g = newGroup("g", "serca", 0, 8);
    g = setSlot(g, 0, m("A"));
    g = setSlot(g, 6, m("B"));
    const small = resize(g, 4);
    expect(small.slots.map((s) => s?.name ?? null)).toEqual(["A", "B", null, null]);
    expect(resize(small, 8).slots).toHaveLength(8);
  });

  it("knows supports and validates stored data", () => {
    expect(isSupport("Bard")).toBe(true);
    expect(isSupport("Sorceress")).toBe(false);
    expect(loadGroups("x")).toBeNull();
    expect(loadGroups([{ id: "g", raidId: "serca", size: 8, slots: [] }, { id: 1 }])).toHaveLength(1);
  });
});
