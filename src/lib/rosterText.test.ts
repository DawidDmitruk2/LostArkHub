import { describe, expect, it } from "vitest";
import type { PlannerState } from "./planner";
import { addPower, addSection, addToRoster, charactersIn, characterLine, defaultRoster, discordText, editInRoster, emojiName, missingFrom, parseRoster, readNumber, rosterOf, rosterTable, rosterUrl, sectionsOf, setLevels } from "./rosterText";

const char = (name: string, className: string, ilvl: number, raids: unknown[] = []) => ({ id: name, name, className, ilvl, raids, extras: [] });
const chars = [char("Snack", "Reaper", 1710.5), char("Lightsóut", "Breaker", 1780.8), char("Snackeater", "Souleater", 1720, [{ raidId: "serca", mode: 0 }])];
const state = { version: 2, characters: chars, done: {}, periods: { daily: 0, weekly: 0 }, region: "CE" } as unknown as PlannerState;

describe("roster text", () => {
  it("starts from the planner", () => {
    expect(defaultRoster(state).text).toBe(
      "My roster\n\n-----MAIN-----\nLightsóut - 1780\n\n-----Gold earners-----\nSnackeater - 1720",
    );
  });

  it("starts with combat power when the planner has it", () => {
    expect(defaultRoster({ ...state, characters: strong } as unknown as PlannerState).text).toBe("My roster\n\n-----MAIN-----\nLights - 1780 :dps: 4512");
  });

  it("replaces a first version from before, but nothing that was edited", () => {
    const old = "My roster\n\n[Full roster](bible)\n\n-----MAIN-----\nLightsóut - 1700 :dps: 5\n\n-----Gold earners-----\nSnackeater - 1720\n\n-----Bench-----\nSnack - 1700";
    expect(rosterOf({ text: old, editedAt: 5 }, state)).toEqual(defaultRoster(state));
    expect(rosterOf(null, state)).toEqual(defaultRoster(state));
    for (const text of [old.replace("My roster", "Dawid"), old.replace("Snackeater - 1720", "Snackeater - 1720 (alt)"), old + "\n:bard: Pal", old.replace("-----Bench-----\n", ""), "My roster"]) expect(rosterOf({ text, editedAt: 5 }, state).text).toBe(text);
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

  it("finds names typed without accents, preferring an exact one", () => {
    expect(setLevels("Lightsout - 1770", chars)).toBe("Lightsout - 1780");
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

  it("handles item levels of 1 to 4 digits", () => {
    const low = [char("Newbie", "Bard", 302.5)];
    expect(setLevels("Newbie - 460\nNewbie: 7\nNewbie - 45 (since 2026)", low)).toBe("Newbie - 302\nNewbie: 302\nNewbie - 302 (since 2026)");
  });

  const strong = [
    { ...char("Lights", "Breaker", 1780), combatPower: { score: 4512.345 } },
    { ...char("Pala", "Paladin", 1700), combatPower: { score: 900, support: true }, cpByRole: { dps: 2000, support: 950 } },
  ];

  it("shows combat power in the colour of the role", () => {
    expect(characterLine(strong[0])).toBe("Lights - 1780 :dps: 4512");
    expect(addPower("Pala - 1700", strong)).toBe("Pala - 1700 :support: 950");
    expect(parseRoster("Lights - 1780 :dps: 4,500.75 (main)", strong, "")[0].parts).toEqual([{ text: "Lights - 1780 " }, { text: "4500", power: "dps" }, { text: " (main)" }]);
    expect(discordText("Pala :support: 7", strong, "", (n) => `<${n}> `)).toBe("<Paladin> Pala <support> 7");
  });

  it("keeps combat power up to date without mixing it up with the item level", () => {
    expect(setLevels("Lights\nLights - 1 :dps: 1\nPala :dps: 5 (alt)", strong, false)).toBe("Lights\nLights - 1780 :dps: 4512\nPala :dps: 2000 (alt)");
    const synced = setLevels("Lights :dps: 9999\nLights (main)\nPala - 1\nPal - 1 :dps: 1", strong);
    expect(synced).toBe("Lights - 1780 :dps: 4512\nLights - 1780 :dps: 4512 (main)\nPala - 1700 :support: 950\nPal - 1 :dps: 1");
    expect(setLevels(synced, strong)).toBe(synced);
    expect(addPower("Lights - 1700 (x)\nPala :dps: 1", strong)).toBe("Lights - 1700 :dps: 4512 (x)\nPala :dps: 1");
  });

  it("lines up item levels and combat power", () => {
    const text = "Me\nLights - 1780 :dps: 4512 (main)\n:bard: Bádragon - 312 :support: 7\n:bard: Solo\n:bard: [Ren](https://x.example) - 1650\n:bard: AVeryLongNameIndeed - 1700";
    expect(discordText(text, strong, "", (n) => `<${n}>`, true).split("\n")).toEqual([
      "Me",
      "<Breaker>`Lights    1780` <dps>4512 (main)",
      "<Bard>`Bádragon   312` <support>7",
      "<Bard>`Solo          `",
      "<Bard>[Ren](<https://x.example>) - 1650",
      "<Bard>`AVeryLongNameIndeed  1700`",
    ]);
  });

  it("becomes a table per section, with the other text around it", () => {
    const text = "Me\n\n[Full](bible)\n\n---MAIN---\nLights - 1780 (main) :dps: 4512.9\n\nnote\n---Bench---\n:bard: Solo";
    expect(rosterTable(text, strong, "u")).toEqual([
      { text: [[{ text: "Me" }], [], [{ text: "Full", url: "u" }]] },
      { title: "MAIN", rows: [{ className: "Breaker", name: [{ text: "Lights (main)" }], ilvl: "1780", power: { role: "dps", value: "4512" } }] },
      { text: [[{ text: "note" }]] },
      { title: "Bench", rows: [{ className: "Bard", name: [{ text: "Solo" }] }] },
    ]);
  });

  const pasted = `Chris 🇸🇰 24, back to chill 
+- Sok's neighbour :MokokoJail: 
playing from time to time ✨
weird flex, but got all mokokos 🌱
emotionally unstable :sus~1: 
Grandfather of this static

----- Main Pooper -----
:shadowhunter: 1770,00 - Shadowkristofkoo 

----- Alt Poopers -----
:reaper: 1750,00 - Reaperkristofkoo 
:slayer: 1733,33 - Slayerkristofkoo 
:Valkyrie: 1750,00 - Valkyristofkoo 
:souleater: 1733,33 - EatYourMommy (-> EatYourDaddy's stepsister)
:deathblade: 1713,33 - Kristofkoooo
 
----- Huh Poopers -----
:arcana: 1700 Ladydelucy 
:artist~1: 1700 Bubblykristofkoo
:Aeromancer: 1600 Stormykristofkoo
:berserker: 1590 Jumpykristofkoo 

Cycle of playing: 
May 2022 - September 2024
May 2025 - November 2025
✨beat Kazeros NM 1x, week 3 ✨ then quit xd
June 2026 - `;

  it("divides a roster pasted from Discord, with the item level first", () => {
    const blocks = rosterTable(pasted, [], "");
    const rows = (b: (typeof blocks)[number]) => b.rows?.map((r) => `${r.className}|${r.name.map((p) => p.text).join("")}|${r.ilvl}`);
    expect(blocks.map((b) => b.title)).toEqual([undefined, "Main Pooper", "Alt Poopers", "Huh Poopers", undefined]);
    expect(blocks[0].text).toHaveLength(6);
    expect(rows(blocks[1])).toEqual(["Shadowhunter|Shadowkristofkoo|1770"]);
    expect(rows(blocks[2])).toEqual(["Reaper|Reaperkristofkoo|1750", "Slayer|Slayerkristofkoo|1733", "Valkyrie|Valkyristofkoo|1750", "Souleater|EatYourMommy|1733", "Deathblade|Kristofkoooo|1713"]);
    expect(blocks[2].notes).toEqual([[{ text: "EatYourMommy (-> EatYourDaddy's stepsister)" }]]);
    expect(rows(blocks[3])).toEqual(["Arcanist|Ladydelucy|1700", "Artist|Bubblykristofkoo|1700", "Aeromancer|Stormykristofkoo|1600", "Berserker|Jumpykristofkoo|1590"]);
    expect(blocks[4].text!.map((l) => l.map((p) => p.text).join("").trim())).toEqual(["Cycle of playing:", "May 2022 - September 2024", "May 2025 - November 2025", "✨beat Kazeros NM 1x, week 3 ✨ then quit xd", "June 2026 -"]);
  });

  it("edits, adds to and syncs a pasted roster without touching the rest", () => {
    const lines = pasted.split("\n");
    const changed = (next: string) => next.split("\n").filter((l) => !lines.includes(l));
    const people = charactersIn(pasted, []);
    expect(people).toHaveLength(10);
    const eat = people.find((c) => c.name === "EatYourMommy")!;
    expect(changed(editInRoster(pasted, eat, { name: "EatYourMommy", ilvl: "1740", power: { role: "dps", value: "5" } }))).toEqual([":souleater: EatYourMommy - 1740 :dps: 5 (-> EatYourDaddy's stepsister)"]);
    const added = addToRoster(pasted, { name: "New", className: "Bard", ilvl: 1600 }).split("\n");
    expect(added[added.indexOf(":bard: New - 1600") - 1]).toBe(":berserker: 1590 Jumpykristofkoo ");
    expect(addToRoster(pasted, { name: "New", className: "Bard" }, 0).split("\n")[9]).toBe(":bard: New");
    const mine = [char("Ladydelucy", "Arcanist", 1710), char("Reaperkristofkoo", "Reaper", 1755)];
    expect(changed(setLevels(pasted, mine))).toEqual([":reaper: Reaperkristofkoo - 1755 ", ":arcana: Ladydelucy - 1710 "]);
    expect(setLevels("In 24 Lights went out\n1770 - Lights", strong)).toBe("In 24 Lights went out\nLights - 1780 :dps: 4512");
  });

  it("knows other ways to write class emojis and headings", () => {
    const names = (t: string) => charactersIn(t, []).map((c) => c.className);
    expect(names("<:bard:123> A - 1\n:sorc: B\n:class_reaper: C\n:gl: D\n- :guardian_knight~2: E")).toEqual(["Bard", "Sorceress", "Reaper", "Gunlancer", "Guardian Knight"]);
    expect(names(":smile: hi\n:art: x\n:soul: y\n:MokokoJail: z")).toEqual([]);
    expect(sectionsOf("**My mains**\n:bard: A\n== Alts ==\n\n:bard: B\nBench:\n:bard: C\n**bold** text\nCycle:\nMay 2022 - June").map((s) => s.title)).toEqual(["My mains", "Alts", "Bench"]);
  });

  it("adds sections in the style of the others", () => {
    const text = "Me\n\n--- A ---\n:bard: X - 1\n\n--- B ---\n:bard: Y - 2\n\nbye";
    const added = addSection(text, "C");
    expect(added).toBe("Me\n\n--- A ---\n:bard: X - 1\n\n--- B ---\n:bard: Y - 2\n\n--- C ---\n\nbye");
    expect(addSection(text, "C", 0)).toBe("Me\n\n--- A ---\n:bard: X - 1\n\n--- C ---\n\n--- B ---\n:bard: Y - 2\n\nbye");
    expect(addSection(text, "C", -1)).toBe("Me\n\n--- C ---\n\n--- A ---\n:bard: X - 1\n\n--- B ---\n:bard: Y - 2\n\nbye");
    // Someone moved there goes right below the heading, not below the text at the end.
    expect(editInRoster(added, charactersIn(added, [])[0], { name: "X", ilvl: "1" }, 2)).toBe("Me\n\n--- A ---\n\n--- B ---\n:bard: Y - 2\n\n--- C ---\n:bard: X - 1\n\nbye");
    expect(addSection(":bard: X\nbye", "C")).toBe(":bard: X\n\n-----C-----\n\nbye");
    expect(addSection("", "C")).toBe("-----C-----");
    expect(sectionsOf(addSection(pasted, "New")).map((s) => s.title)).toEqual(["Main Pooper", "Alt Poopers", "Huh Poopers", "New"]);
  });

  it("reads numbers of any size", () => {
    expect(["7", "45", "4,512.34", "4512,34", "12 345", "4512"].map(readNumber)).toEqual([7, 45, 4512.34, 4512.34, 12345, 4512]);
    expect(["", "0", "-5", "4k", "1.2.3"].map(readNumber)).toEqual([null, null, null, null, null]);
  });

  const text = "Me 2026\n---MAIN---\nLights - 1780 (main)\n\n---Bench---\n:bard: Pal the 2nd: 1700 :support: 45\n:reaper: [Ren](https://x.example) - 1650\n:artist: Solo";

  it("finds the characters in the text", () => {
    expect(charactersIn(text, strong)).toEqual([
      { line: 2, className: "Breaker", name: "Lights", ilvl: "1780" },
      { line: 5, className: "Bard", name: "Pal the 2nd", ilvl: "1700", power: { role: "support", value: "45" } },
      { line: 6, className: "Reaper", name: "[Ren](https://x.example)", ilvl: "1650" },
      { line: 7, className: "Artist", name: "Solo" },
    ]);
  });

  it("edits, moves and removes one character", () => {
    const [lights, pal, ren, solo] = charactersIn(text, strong);
    const line = (t: string, n: number) => t.split("\n")[n];
    expect(editInRoster(text, lights, { name: "Lights", ilvl: "1780" })).toBe(text);
    expect(line(editInRoster(text, lights, { name: "Dark", ilvl: "1785", power: { role: "dps", value: "5" } }), 2)).toBe(":breaker: Dark - 1785 :dps: 5 (main)");
    expect(line(editInRoster(text, pal, { name: "Pal", ilvl: "" }), 5)).toBe(":bard: Pal");
    expect(line(editInRoster(text, ren, { name: ren.name, ilvl: "1660" }), 6)).toBe(":reaper: [Ren](https://x.example) - 1660");
    expect(editInRoster(text, solo, { name: "Solo", ilvl: "7" }, 0).split("\n").slice(2)).toEqual(["Lights - 1780 (main)", ":artist: Solo - 7", "", "---Bench---", text.split("\n")[5], text.split("\n")[6]]);
    expect(editInRoster(text, lights, { name: "Lights", ilvl: "1780" }, 1).split("\n").slice(1)).toEqual(["---MAIN---", "", ...text.split("\n").slice(4), "Lights - 1780 (main)"]);
    expect(editInRoster(text, solo, { name: "", ilvl: "" }, "remove")).toBe(text.replace("\n:artist: Solo", ""));
  });

  it("adding someone again keeps the numbers that weren't given", () => {
    expect(addToRoster("x\n:bard: Pal - 1700 :support: 45", { name: "Pal", className: "Bard", ilvl: 1710 })).toBe("x\n:bard: Pal - 1710 :support: 45");
  });

  it("knows who isn't in the text yet", () => {
    expect(missingFrom("Snackeater - 1720", chars).map((c) => c.name)).toEqual(["Snack", "Lightsóut"]);
  });
});
