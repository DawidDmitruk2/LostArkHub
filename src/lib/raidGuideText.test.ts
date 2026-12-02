import { describe, expect, it } from "vitest";
import { RAID_GUIDES } from "../data/raids";
import { applyText, textOf, type GuideText } from "./raidGuideText";

const cathedral = RAID_GUIDES.find((r) => r.slug === "cathedral")!;
const serca = RAID_GUIDES.find((r) => r.slug === "serca")!;

/** An edit saved before gates had type / weakness fields. */
const legacy = (t: GuideText): GuideText => ({ ...t, gates: t.gates.map(({ bossType: _a, weakness: _b, ...g }) => g) });

describe("raid guide text", () => {
  it("each gate has its own type and weakness", () => {
    const text = textOf(serca);
    text.gates[1] = { ...text.gates[1], bossType: "Demon", weakness: "Holy" };
    const raid = applyText(serca, text);
    expect(raid.gates.map((g) => [g.bossType, g.weakness])).toEqual([
      ["", ""],
      ["Demon", "Holy"],
    ]);
  });

  it("lifts a 'Monster type …, weak to …' line out of older edits onto every gate", () => {
    const old = legacy(textOf(serca));
    old.general = ["Monster type Demon, weak to Holy. Can be taunted.", ...old.general];
    const raid = applyText(serca, old);
    expect(raid.gates.every((g) => g.bossType === "Demon" && g.weakness === "Holy")).toBe(true);
    expect(raid.general[0]).toBe("Can be taunted.");
  });

  it("older edits keep the built-in values; a raid-wide value fills gates without their own", () => {
    expect(applyText(cathedral, legacy(textOf(cathedral))).gates[1]).toMatchObject({ bossType: "Humanoid", weakness: "Dark" });
    const raidWide = { ...legacy(textOf(serca)), bossType: "Demon", weakness: "Holy" };
    expect(applyText(serca, raidWide).gates[0]).toMatchObject({ bossType: "Demon", weakness: "Holy" });
  });
});
