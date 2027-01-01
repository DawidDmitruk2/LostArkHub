import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLASSES, classIcon } from "./classes";

describe("classIcon", () => {
  it("has an icon file for every class", () => {
    for (const c of CLASSES) {
      const icon = classIcon(c.name)!;
      expect(existsSync(`public${icon}`), c.name).toBe(true);
      expect(existsSync(`public${icon.replace("/classes/", "/classes/large/")}`), `${c.name}, large`).toBe(true);
    }
    expect(classIcon("guardian knight")).toBe("/classes/guardian-knight.webp");
  });

  it("falls back to the base class icon, and none without a class", () => {
    expect(classIcon("Warrior Male")).toBe("/classes/warrior.webp");
    expect(classIcon("Martial Artist Female")).toBe("/classes/martial-artist.webp");
    expect(classIcon("Gunner Female")).toBe("/classes/gunner.webp");
    expect(classIcon("Something New")).toBe("/classes/warrior.webp");
    for (const g of ["warrior", "mage", "martial-artist", "assassin", "gunner", "specialist"]) expect(existsSync(`public/classes/${g}.webp`)).toBe(true);
    expect(classIcon("")).toBeNull();
    expect(classIcon(undefined)).toBeNull();
  });
});
