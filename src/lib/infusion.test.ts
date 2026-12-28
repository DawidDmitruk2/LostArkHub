import { describe, expect, it } from "vitest";
import { GRADES, KINDS, MAX_PHASE, PHASES, averageInfusions, infuse, infuseUntil, newSlot, pick, save, transmute } from "./infusion";

/** Small seeded generator, so results don't change between runs. */
const seeded = (a = 1) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe("Magick Infusion", () => {
  it("odds add up to 100% and rolls follow them", () => {
    for (const table of [KINDS, GRADES]) {
      expect(table.reduce((a, x) => a + x.chance, 0)).toBeCloseTo(1);
      const rng = seeded();
      const n = 100_000;
      const seen = table.map(() => 0);
      for (let i = 0; i < n; i++) seen[pick(table, rng)]++;
      table.forEach((x, i) => expect(Math.abs(seen[i] / n - x.chance)).toBeLessThan(0.006));
    }
  });

  // 29.0 and 516.1 are what loagg.com publishes for the same official table.
  it("averages match the published ones", () => {
    expect(averageInfusions(1)).toBeCloseTo(29.0, 1);
    expect(PHASES.reduce((a, _, i) => a + averageInfusions(i + 1), 0)).toBeCloseTo(516.1, 0);
  });

  it("the simulated climb to the top phase takes about that long", () => {
    const rng = seeded(7);
    let total = 0;
    for (let i = 0; i < 1000; i++) total += infuseUntil(newSlot(), (s) => s.phase === MAX_PHASE, 5000, rng).infusions;
    expect(Math.abs(total / 1000 - 516)).toBeLessThan(20);
  });

  it("transmuting changes one part of one line, 3 times at most, and never after saving", () => {
    const rng = seeded(3);
    let s = infuse(newSlot(), rng);
    const before = s.rolled!;
    s = transmute(s, 1, "kind", rng);
    expect(s.rolled![0]).toEqual(before[0]);
    expect(s.rolled![1].grade).toBe(before[1].grade);
    s = transmute(transmute(s, 0, "grade", rng), 0, "grade", rng);
    expect(s.transmutesLeft).toBe(0);
    expect(transmute(s, 0, "grade", rng)).toBe(s);
    const saved = save(s);
    expect(saved.saved).toEqual(s.rolled);
    expect(transmute(saved, 0, "kind", rng)).toBe(saved);
  });

  it("gains no XP at the top phase", () => {
    const s = infuse({ ...newSlot(), phase: MAX_PHASE }, () => 0);
    expect([s.phase, s.xp]).toEqual([MAX_PHASE, 0]);
  });
});
