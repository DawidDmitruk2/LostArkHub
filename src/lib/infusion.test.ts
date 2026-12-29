import { describe, expect, it } from "vitest";
import { amountText, averageForGoal, GRADES, KINDS, MAX_PHASE, meetsGoal, PHASES, averageInfusions, infuse, infuseUntil, newSlot, phaseBonus, pick, powerChange, powerOf, rollForGoal, save, transmute, transmutePlan } from "./infusion";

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

  // Read off the screenshots in Smilegate's Magick Infusion guide.
  it("amounts and phase bonuses match the game", () => {
    expect(amountText({ kind: 2, grade: 3 }, "artifact", 2)).toBe("+1,989");
    expect(amountText({ kind: 6, grade: 2 }, "artifact", 2)).toBe("+552");
    expect(amountText({ kind: 0, grade: 4 }, "artifact", 2)).toBe("+1.72%");
    expect(amountText({ kind: 0, grade: 3 }, "artifact", 2)).toBe("+1.27%");
    expect(amountText({ kind: 0, grade: 2 }, "artifact", 2)).toBe("+0.64%");
    expect(amountText({ kind: 0, grade: 3 }, "accessory", 1)).toBe("+0.37%");
    expect(amountText({ kind: 4, grade: 4 }, "accessory", 1)).toBeNull();
    // Player screenshots: an artifact slot at phase 7 and an accessory slot at phase 5.
    expect([4, 2, 0].map((grade) => amountText({ kind: 0, grade }, "artifact", 7))).toEqual(["+2.85%", "+1.06%", "+0.62%"]);
    expect([4, 1].map((grade) => amountText({ kind: 0, grade }, "accessory", 5))).toEqual(["+0.80%", "+0.24%"]);
    expect(amountText({ kind: 1, grade: 0 }, "accessory", 5)).toBe("+0.12%");
    expect(phaseBonus("artifact", 2)).toBe(0.23);
    expect(phaseBonus("accessory", 1)).toBe(0);
  });

  it("tells whether saving raises Combat Power", () => {
    const line = (kind: number, grade: number) => ({ kind, grade });
    // The guide's earring: 5,615.68 -> 5,650.54.
    const before = [line(2, 2), line(6, 2), line(2, 2)];
    const after = [line(0, 3), line(2, 1), line(0, 2)];
    expect(Math.abs(powerOf(after) - powerOf(before) - (5650.54 / 5615.68 - 1) * 100)).toBeLessThan(0.03);
    // The guide's ring, with nothing saved: 5,602.90 -> 5,606.88 (its Skill Power was 0.05% then, 0.11% now).
    expect(powerChange(null, [line(0, 0), line(3, 1), line(5, 2)])).toBe(1);
    expect(powerChange(before, after)).toBe(1);
    expect(powerChange(after, before)).toBe(-1);
    expect(powerChange(before, [...before].reverse())).toBe(0);
    expect(powerChange(null, [line(4, 4), line(5, 4), line(6, 4)])).toBe(0);
  });

  it("the averages for a goal match simulated rolls, with and without transmuting", () => {
    const goals = [{ kinds: [0], grade: 0, lines: 1 }, { kinds: [0, 1], grade: 2, lines: 1 }, { kinds: [0, 1], grade: 0, lines: 2 }];
    for (const goal of goals)
      for (const rerolls of [0, 1, 3]) {
        const rng = seeded(11);
        const n = 10_000;
        let infusions = 0;
        let transmutes = 0;
        for (let i = 0; i < n; i++) {
          const s = rollForGoal(newSlot(), goal, rerolls, 50_000, rng);
          expect(meetsGoal(s.rolled!, goal)).toBe(true);
          infusions += s.infusions;
          transmutes += s.transmutes;
        }
        const want = averageForGoal(goal, rerolls);
        expect(Math.abs(infusions / n / want.infusions - 1)).toBeLessThan(0.04);
        expect(Math.abs(transmutes / n - want.transmutes)).toBeLessThan(0.04 * want.transmutes + 1e-9);
      }
    expect(averageForGoal({ kinds: [0], grade: 0, lines: 3 }).infusions).toBeCloseTo(1 / 0.045 ** 3);
  });

  it("doesn't waste transmutes on a goal that is met or out of reach", () => {
    const plan = transmutePlan({ kinds: [0], grade: 4, lines: 2 });
    const [none, half, full] = [{ kind: 6, grade: 0 }, { kind: 0, grade: 0 }, { kind: 0, grade: 4 }];
    expect(plan.best([full, full, none], 3).move).toBeNull();
    expect(plan.best([none, none, none], 3).move).toBeNull();
    expect(plan.best([full, half, none], 1).move).toEqual({ line: 1, what: "grade" });
  });

  it("gains no XP at the top phase", () => {
    const s = infuse({ ...newSlot(), phase: MAX_PHASE }, () => 0);
    expect([s.phase, s.xp]).toEqual([MAX_PHASE, 0]);
  });
});
