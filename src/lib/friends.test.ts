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
