import { describe, expect, it } from "vitest";
import { topCharacterName } from "./friends";
import { addCharacter, defaultState, newCharacter } from "./planner";

describe("friend names", () => {
  it("uses the highest item level character", () => {
    let p = defaultState({ daily: 1, weekly: 1 });
    expect(topCharacterName(p)).toBeNull();
    expect(topCharacterName(null)).toBeNull();
    p = addCharacter(p, newCharacter("a", "Alt", { ilvl: 1720 }));
    p = addCharacter(p, newCharacter("b", "Main", { ilvl: 1765 }));
    p = addCharacter(p, newCharacter("c", "NoIlvl"));
    expect(topCharacterName(p)).toBe("Main");
  });
});

describe("friend progress", () => {
  it("shows a friend's cleared raids as done, partial clears as gates left, and last week's ticks as cleared", async () => {
    const { toFriends, periodsNow } = await import("./friends");
    const { raidsLeft, toggleAll, toggleGate } = await import("./planner");
    const now = periodsNow();
    let p = addCharacter(defaultState(now), newCharacter("c1", "Main", { ilvl: 1780 }));
    const [a, b] = p.characters[0].raids.map((r) => r.raidId);
    p = toggleAll(p, "c1", a, 2);
    p = toggleGate(p, "c1", b, 0);
    const friend = (planner: unknown) => toFriends({ code: "ME", friends: [{ code: "ABCD1234", name: "", picture: "", planner, updatedAt: null }] }, {})[0];

    const f = friend(p);
    const left = raidsLeft(f.planner!, f.planner!.characters[0]);
    expect(left.find((r) => r.raidId === a)).toBeUndefined();
    expect(left.find((r) => r.raidId === b)?.left).toEqual([1]);

    // Saved before this week's reset: their ticks no longer count.
    const stale = friend({ ...p, periods: { daily: now.daily - 7 * 86_400_000, weekly: now.weekly - 7 * 86_400_000 } });
    expect(raidsLeft(stale.planner!, stale.planner!.characters[0]).find((r) => r.raidId === a)?.left).toEqual([0, 1]);
  });
});
