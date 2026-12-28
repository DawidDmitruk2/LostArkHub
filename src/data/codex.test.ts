import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { CODEX, CODEX_CATEGORIES, ITEM_ICONS } from "./codex";
import { PART2_RAIDS, chanceDrops, guaranteedDrops } from "./part2Raids";

it("every codex item has an icon, a use and a source, and no name is listed twice", () => {
  for (const i of CODEX) {
    expect(existsSync(`public/items/${i.icon}.webp`), i.name).toBe(true);
    expect(i.use && i.sources.length, i.name).toBeTruthy();
  }
  expect(new Set(CODEX.map((i) => i.name)).size).toBe(CODEX.length);
  for (const c of CODEX_CATEGORIES) expect(CODEX.some((i) => i.category === c), c).toBe(true);
});

it("covers everything the raids drop", () => {
  const icons = new Set(CODEX.map((i) => i.icon));
  for (const r of PART2_RAIDS) for (const d of [...guaranteedDrops(r), ...chanceDrops(r, "party")]) expect(icons.has(d.icon), d.name).toBe(true);
});

it("the icon picker offers every codex icon, and all of them exist", () => {
  for (const i of ITEM_ICONS) expect(existsSync(`public/items/${i}.webp`), i).toBe(true);
  for (const i of CODEX) expect(ITEM_ICONS, i.name).toContain(i.icon);
});
