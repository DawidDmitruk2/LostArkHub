import { describe, expect, it } from "vitest";
import { GEAR, averageConversions, convert, convertUntil, effectsFor, isFinished, newPiece, PIECES, refine, valueAt, valueTier, EFFECT_INFO } from "./refining";

const seeded = (a = 1) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe("Refining", () => {
  it("odds add up to 100% on every line of every gear type", () => {
    for (const g of GEAR) for (let l = 0; l < 5; l++) expect(effectsFor(g.id, l).reduce((a, e) => a + e.chance, 0)).toBeCloseTo(1);
  });

  it("special effects only appear on lines 3 and 5", () => {
    expect([0, 1, 2, 3, 4].map((l) => effectsFor("armor", l)[0].name)).toEqual(["Weapon Power", "Weapon Power", "Maximization", "Weapon Power", "Maximization"]);
    expect(effectsFor("accessory", 2)[0].name).toBe("Proficiency");
    for (const { id } of GEAR) expect(EFFECT_INFO).toHaveProperty(effectsFor(id, 2)[0].name);
  });

  it("values run from the lowest to the highest and are cut off, not rounded", () => {
    const [wp, , , , , stagger] = effectsFor("weapon", 0);
    expect([valueAt(wp, 0), valueAt(wp, 5)]).toEqual([0.3, 0.6]);
    expect([valueAt(stagger, 0), valueAt(stagger, 1), valueAt(stagger, 5)]).toEqual([0.17, 0.2, 0.33]);
  });

  // Colours in Smilegate's refining guide: 0.08% green, 7 blue, 16 purple, Spark orange.
  it("colours values like the game", () => {
    const [, , , mp, , stagger] = effectsFor("accessory", 0);
    const line = (effect: number, value: number, spark = false) => ({ effect, value, spark });
    expect(valueTier(stagger, line(5, 0.08))).toBe(1);
    expect(valueTier(mp, line(3, 7))).toBe(2);
    expect(valueTier(effectsFor("accessory", 2)[3], line(3, 16))).toBe(3);
    expect(valueTier(stagger, line(5, 0.17, true))).toBe(4);
    expect(PIECES).toHaveLength(16);
  });

  it("unlocks 5 lines and then stops", () => {
    const rng = seeded();
    let p = newPiece("weapon");
    for (let i = 0; i < 7; i++) p = refine(p, rng);
    expect(p.lines).toHaveLength(5);
  });

  it("Spark stays through conversions, and Spark on the best effect locks the line", () => {
    const rng = seeded(5);
    let p = { ...newPiece("weapon"), lines: [{ effect: 3, value: 36, spark: true }] };
    for (let i = 0; i < 20 && !isFinished(p.lines[0]); i++) {
      p = convert(p, 0, rng);
      expect(p.lines[0].value).toBe(effectsFor("weapon", 0)[p.lines[0].effect].range[2]);
    }
    const locked = { ...p, lines: [{ effect: 0, value: 0.9, spark: true }] };
    expect(convert(locked, 0, rng)).toBe(locked);
  });

  it("going for Spark on a lesser effect can end on the best one instead", () => {
    const rng = seeded(13);
    const n = 20_000;
    const [best, , , mp] = effectsFor("armor", 0);
    let total = 0;
    let got = 0;
    for (let i = 0; i < n; i++) {
      const p = convertUntil({ ...newPiece("armor"), lines: [{ effect: 4, value: 160, spark: false }] }, 0, 3, true, 10_000, rng);
      total += p.conversions;
      if (p.lines[0].effect === 3) got++;
    }
    expect(Math.abs(total / n / averageConversions(mp.chance + best.chance, true) - 1)).toBeLessThan(0.03);
    expect(got / n).toBeCloseTo(mp.chance / (mp.chance + best.chance), 1);
  });

  it("the averages shown match simulated conversions", () => {
    for (const spark of [false, true]) {
      const rng = seeded(9);
      let total = 0;
      const n = 20_000;
      for (let i = 0; i < n; i++) total += convertUntil({ ...newPiece("armor"), lines: [{ effect: 3, value: 3, spark: false }] }, 0, 0, spark, 10_000, rng).conversions;
      const want = averageConversions(0.05, spark);
      expect(Math.abs(total / n - want) / want).toBeLessThan(0.03);
    }
  });
});
