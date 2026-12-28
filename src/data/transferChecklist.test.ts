import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { itemSegments } from "../lib/itemText";
import { CONVERSIONS, daysUntil, TASK_GROUPS, TRANSITION_MAINTENANCE } from "./transferChecklist";

const tasks = TASK_GROUPS.flatMap((g) => g.tasks);

describe("transfer checklist", () => {
  it("splits item names out of the text", () => {
    expect(itemSegments("Use {gold|Gold} now")).toEqual([{ text: "Use " }, { icon: "gold", text: "Gold" }, { text: " now" }]);
  });

  it("has unique ids and an icon on every task", () => {
    expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
    for (const t of tasks) expect(!!t.icons?.length || !!t.glyph, t.id).toBe(true);
  });

  it("has a picture for every item icon", () => {
    const texts = [...tasks.map((t) => t.text), ...CONVERSIONS.flatMap((c) => [c.from, c.to, c.note ?? ""])];
    const names = [...tasks.flatMap((t) => t.icons ?? []), ...texts.flatMap((t) => itemSegments(t).flatMap((s) => s.icon ?? []))];
    for (const n of names) expect(existsSync(`public/items/${n}.webp`), n).toBe(true);
    for (const t of texts) expect(itemSegments(t).filter((s) => !s.icon).map((s) => s.text).join("")).not.toMatch(/[{}|]/);
  });
});

describe("transition maintenance countdown", () => {
  it("counts whole days to January 18 UTC and stops at zero", () => {
    expect(new Date(TRANSITION_MAINTENANCE).toISOString()).toBe("2027-01-18T00:00:00.000Z");
    expect(daysUntil(TRANSITION_MAINTENANCE, Date.UTC(2026, 11, 21, 12))).toBe(28);
    expect(daysUntil(TRANSITION_MAINTENANCE, Date.UTC(2027, 0, 17, 23))).toBe(1);
    expect(daysUntil(TRANSITION_MAINTENANCE, Date.UTC(2027, 0, 18, 1))).toBe(0);
  });
});
