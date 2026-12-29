import { describe, expect, it } from "vitest";
import type { PlannerState } from "./planner";
import { defaultRoster, discordText, emojiName, missingFrom, parseRoster, rosterUrl, setLevels, updateLevels } from "./rosterText";

const char = (name: string, className: string, ilvl: number, raids: unknown[] = []) => ({ id: name, name, className, ilvl, raids, extras: [] });
const chars = [char("Snack", "Reaper", 1710.5), char("Lightsóut", "Breaker", 1780.8), char("Snackeater", "Souleater", 1720, [{ raidId: "serca", mode: 0 }])];
const state = { version: 2, characters: chars, done: {}, periods: { daily: 0, weekly: 0 }, region: "CE" } as unknown as PlannerState;

describe("roster text", () => {
  it("starts from the planner", () => {
    expect(defaultRoster(state).text).toBe(
      "My roster\n\n[Full roster](bible)\n\n-----MAIN-----\nLightsóut - 1780\n\n-----Gold earners-----\nSnackeater - 1720\n\n-----Bench-----\nSnack - 1710",
    );
  });

  it("finds classes by name or by a typed class, and keeps other text as it is", () => {
    const lines = parseRoster("Snackeater - 1\nsnack - 1\n:guardian_knight: Friend - 1700\n:smile: hi\nSnacks", chars, "");
    expect(lines.map((l) => l.className)).toEqual(["Souleater", "Reaper", "Guardian Knight", undefined, undefined]);
    expect(lines[2].parts).toEqual([{ text: "Friend - 1700" }]);
    expect(lines[3].parts).toEqual([{ text: ":smile: hi" }]);
  });

  it("becomes a Discord message with class emojis, and links without a preview", () => {
    const text = "Dawid, 22\n[Full roster](bible) [b](https://x.example/y)\nSnack - 1710";
    expect(discordText(text, chars, rosterUrl(state), (c) => `:${emojiName(c)}: `)).toBe("Dawid, 22\n[Full roster](<https://lostark.bible/character/CE/Lights%C3%B3ut/roster>) [b](<https://x.example/y>)\n:reaper: Snack - 1710");
    expect(discordText(":bard: Pal", chars, "", () => "")).toBe("Pal");
  });

  it("raises item levels from the planner but never lowers what was typed", () => {
    expect(updateLevels("Lightsóut - 1770 (main)\nSnack - 1750\n:reaper: snack: 1700.25\nPal - 1600\n2026", chars)).toBe("Lightsóut - 1780 (main)\nSnack - 1750\n:reaper: snack: 1710\nPal - 1600\n2026");
  });

  it("finds names typed without accents, preferring an exact one", () => {
    expect(updateLevels("Lightsout - 1770", chars)).toBe("Lightsout - 1780");
    const both = [...chars, char("Lightsout", "Bard", 1600)];
    expect(parseRoster("Lightsout\nLightsóut", both, "").map((l) => l.className)).toEqual(["Bard", "Breaker"]);
  });

  it("/sync sets exact levels of planner characters and leaves every other line alone", () => {
    const others = "My roster 2026\n-----MAIN-----\nPal - 1600\nPal\n:bard: Lightsout - 1500";
    expect(setLevels(`${others}\nLightsóut\nLightsout - \nSnack - 1750\n:reaper: snack (alt)`, chars)).toBe(`${others}\nLightsóut - 1780\nLightsout - 1780\nSnack - 1710\n:reaper: snack - 1710 (alt)`);
  });

  it("/sync replaces a mistyped number instead of adding one", () => {
    const fix = (line: string) => setLevels(line, chars);
    expect(fix(":breaker: Lightsóut - 1231231")).toBe(":breaker: Lightsóut - 1780");
    expect(fix("Lightsóut - 178")).toBe("Lightsóut - 1780");
    expect(fix("Lightsóut: 17800 (main)")).toBe("Lightsóut: 1780 (main)");
    expect(fix("Lightsóut - 1770,5")).toBe("Lightsóut - 1780");
    expect(fix("Lightsóut 2 - 1700")).toBe("Lightsóut 2 - 1780");
    expect(fix(fix("Lightsóut - 1231231"))).toBe("Lightsóut - 1780");
  });

  it("knows who isn't in the text yet", () => {
    expect(missingFrom("Snackeater - 1720", chars).map((c) => c.name)).toEqual(["Snack", "Lightsóut"]);
  });
});
