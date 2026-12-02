import { describe, expect, it } from "vitest";
import { RAID_GUIDES } from "../data/raids";
import { applyText, textOf } from "./raidGuideText";

const cathedral = RAID_GUIDES.find((r) => r.slug === "cathedral")!;
const serca = RAID_GUIDES.find((r) => r.slug === "serca")!;

describe("raid guide text", () => {
  it("lifts a 'Monster type …, weak to …' line out of older edits", () => {
    const old = textOf(serca);
    delete old.bossType;
    delete old.weakness;
    old.general = ["Monster type Demon, weak to Holy. Can be taunted.", ...old.general];
    const raid = applyText(serca, old);
    expect(raid.bossType).toBe("Demon");
    expect(raid.weakness).toBe("Holy");
    expect(raid.general[0]).toBe("Can be taunted.");
  });

  it("keeps the built-in type for older edits and uses edited values once saved", () => {
    const old = textOf(cathedral);
    delete old.bossType;
    delete old.weakness;
    expect(applyText(cathedral, old)).toMatchObject({ bossType: "Humanoid", weakness: "Dark" });
    expect(applyText(cathedral, { ...textOf(cathedral), weakness: "Holy" }).weakness).toBe("Holy");
  });
});
