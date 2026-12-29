import { describe, expect, it } from "vitest";
import { duplicateGroup, blockReason, isSupport, loadGroups, moveMember, newGroup, parties, requiredIlvl, resize, setSlot, type GroupMember } from "./groups";

const m = (name: string, className?: string) => ({ name, className, source: "typed" as const });

describe("raid groups", () => {
  it("sizes the group from the raid", () => {
    const g = newGroup("g", "belgardin", 2);
    expect(g.slots).toHaveLength(8);
    expect(parties(g)).toHaveLength(2);
    const serca = newGroup("g", "serca", 2);
    expect(serca.size).toBe(4);
    expect(parties(serca)).toHaveLength(1);
    expect(newGroup("g", "cathedral", 0).size).toBe(4);
    expect(newGroup("g", "mordum-extreme", 1).size).toBe(8);
    expect(requiredIlvl(serca)).toBe(1740);
  });

  it("resizes stored groups to their raid's size", () => {
    const old = { ...setSlot(newGroup("g", "belgardin", 0), 6, m("A")), raidId: "serca" };
    const [g] = loadGroups([old])!;
    expect(g.size).toBe(4);
    expect(g.slots.map((s) => s?.name ?? null)).toEqual(["A", null, null, null]);
  });

  it("keeps a character in one slot only", () => {
    let g = setSlot(newGroup("g", "belgardin", 0), 0, m("Ana", "Bard"));
    g = setSlot(g, 5, m("ana"));
    expect(g.slots[0]).toBeNull();
    expect(g.slots[5]?.name).toBe("ana");
    expect(setSlot(g, 9, m("x"))).toBe(g);
  });

  it("keeps members when shrinking if there is room", () => {
    let g = newGroup("g", "belgardin", 0);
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

describe("one character per roster", () => {
  const me = (name: string): GroupMember => ({ name, source: "me" });
  const friend = (name: string, code: string): GroupMember => ({ name, source: "friend", owner: "Pal", roster: `friend:${code}` });

  it("refuses a second character from a roster already in the group; typed names are always allowed", () => {
    let g = setSlot(newGroup("g", "belgardin", 0), 0, me("Main"));
    expect(setSlot(g, 1, me("Alt"))).toBe(g);
    expect(blockReason(g, me("Alt"))).toMatch(/Main/);
    g = setSlot(g, 1, friend("Pal1", "AAAA1111"));
    expect(setSlot(g, 2, friend("Pal2", "AAAA1111"))).toBe(g);
    g = setSlot(g, 2, friend("Other", "BBBB2222"));
    g = setSlot(g, 3, { name: "Rando", source: "typed" });
    g = setSlot(g, 4, { name: "Rando2", source: "typed" });
    expect(g.slots.filter(Boolean)).toHaveLength(5);
    // Replacing a roster's character in its own slot is fine.
    expect(setSlot(g, 0, me("Alt")).slots[0]?.name).toBe("Alt");
  });
});

describe("moving players by dragging", () => {
  const me = (name: string): GroupMember => ({ name, source: "me" });
  const friend = (name: string, code: string): GroupMember => ({ name, source: "friend", owner: "Pal", roster: `friend:${code}` });

  it("moves to an empty slot and swaps with a filled one inside a group", () => {
    const g = setSlot(setSlot(newGroup("g", "belgardin", 0), 0, me("Main")), 5, friend("Pal", "AAAA1111"));
    let out = moveMember([g], { groupId: "g", index: 0 }, { groupId: "g", index: 3 });
    expect(out.groups[0].slots[3]?.name).toBe("Main");
    expect(out.groups[0].slots[0]).toBeNull();
    out = moveMember(out.groups, { groupId: "g", index: 3 }, { groupId: "g", index: 5 });
    expect([out.groups[0].slots[3]?.name, out.groups[0].slots[5]?.name]).toEqual(["Pal", "Main"]);
  });

  it("moves between groups but keeps the one-per-roster rule", () => {
    const a = setSlot(newGroup("a", "belgardin", 0), 0, me("Main"));
    const b = setSlot(setSlot(newGroup("b", "belgardin", 0), 0, me("Alt")), 1, friend("Pal", "AAAA1111"));
    const blocked = moveMember([a, b], { groupId: "a", index: 0 }, { groupId: "b", index: 2 });
    expect(blocked.error).toMatch(/same roster/);
    expect(blocked.groups).toEqual([a, b]);
    // Swapping Main with Alt is fine: each group still has one of my characters.
    const swapped = moveMember([a, b], { groupId: "a", index: 0 }, { groupId: "b", index: 0 });
    expect(swapped.error).toBeUndefined();
    expect([swapped.groups[0].slots[0]?.name, swapped.groups[1].slots[0]?.name]).toEqual(["Alt", "Main"]);
    // Moving the friend into an empty slot of group a works.
    const moved = moveMember([a, b], { groupId: "b", index: 1 }, { groupId: "a", index: 4 });
    expect(moved.groups[0].slots[4]?.name).toBe("Pal");
    expect(moved.groups[1].slots[1]).toBeNull();
  });
});

describe("member roles", () => {
  it("a chosen role overrides the class", async () => {
    const { memberIsSupport } = await import("./groups");
    expect(memberIsSupport({ className: "Bard" })).toBe(true);
    expect(memberIsSupport({ className: "Bard", role: "dps" })).toBe(false);
    expect(memberIsSupport({ className: "Deadeye" })).toBe(false);
  });
});

describe("duplicateGroup", () => {
  it("puts a separate copy right after the group", () => {
    const a = { ...newGroup("a", "serca", 0), when: "Wed 20:00", title: "Static" };
    a.slots[0] = { name: "Pal", source: "typed" };
    const out = duplicateGroup([a, newGroup("b", "serca", 0)], "a", "c");
    expect(out.map((g) => g.id)).toEqual(["a", "c", "b"]);
    expect(out[1]).toEqual({ ...a, id: "c" });
    expect(out[1].slots[0]).not.toBe(a.slots[0]);
  });
});
