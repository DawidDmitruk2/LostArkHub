import { expect, it } from "vitest";
import { existsSync } from "node:fs";
import { PART2_RAIDS, chanceDrops, gradeOdds, guaranteedDrops, tiersFor } from "./part2Raids";

it("requirements and gold rise with difficulty, and bound gold never exceeds the total", () => {
  for (const r of PART2_RAIDS)
    r.tiers.forEach((t, i) => {
      expect(t.partyBound).toBeLessThanOrEqual(t.gold[0] + t.gold[1]);
      const prev = r.tiers[i - 1];
      if (prev) for (const v of [(x: typeof t) => x.ilvl, (x: typeof t) => x.combatPower, (x: typeof t) => x.gold[0] + x.gold[1]]) expect(v(t)).toBeGreaterThan(v(prev));
    });
});

it("splits difficulties and drops by mode, with an icon for every drop", () => {
  const [belgardin, serca, cathedral] = PART2_RAIDS;
  expect(tiersFor(belgardin, "companion").map((t) => t.name)).toEqual(["Normal", "Hard", "Master"]);
  expect(tiersFor(serca, "party").map((t) => t.name)).toEqual(["Hard", "Master", "Nightmare"]);
  expect(guaranteedDrops(belgardin).map((d) => d.amount(belgardin.tiers[3]))).toEqual([6, 10, 115, 345, 4400, 2, 6]);
  expect(guaranteedDrops(cathedral).map((d) => d.amount(cathedral.tiers[0]))).toEqual([4, 6, 40, 120, 3400]);
  for (const r of PART2_RAIDS)
    for (const d of [...guaranteedDrops(r), ...chanceDrops(r, "party")]) expect(existsSync(`public/items/${d.icon}.webp`), d.icon).toBe(true);
});

it("gear grade odds add up to 100% for every difficulty, with special Ancient gear only in Nightmare", () => {
  for (const r of PART2_RAIDS)
    for (const t of r.tiers) {
      const rows = gradeOdds(r, [t]);
      expect(rows.reduce((s, x) => s + (x.chances[0] ?? 0), 0), `${r.name} ${t.name}`).toBeCloseTo(100);
      expect(rows.some((x) => x.grade.includes("+"))).toBe(t.name === "Nightmare");
    }
});
