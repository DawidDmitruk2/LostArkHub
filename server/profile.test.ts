import { afterEach, describe, expect, it, vi } from "vitest";
import tables from "./armoryTables.json";
import { handlePortrait, handleProfile, parseProfile } from "./profile";

/** Turns plain data into SvelteKit's index form, which is what lostark.bible sends. */
function pack(value: unknown): unknown[] {
  const out: unknown[] = [];
  const put = (v: unknown): number => {
    const at = out.push(null) - 1;
    out[at] = Array.isArray(v) ? v.map(put) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)])) : v;
    return at;
  };
  put(value);
  return out;
}
const page = (header: object | null, ...loadouts: object[]) => ({ type: "data", nodes: [null, { data: pack({ header }) }, { data: pack({ loadouts }) }] });
const header = { class: "infighter_male", world: "Arcturus", ilvl: 1781.6666, combatPower: { id: 1, score: 6786.62 }, title: { prefix: 61044, gender: "male" }, portrait: { url: "https://character-cdn.ags.lol/v2_b63c975e3bfd2134_15.webp" } };
const raid = {
  classification: "most_recent_raid",
  stats: [{ type: 3, value: 812253 }, { type: 4, value: 69377 }, { type: 15, value: 1830 }, { type: 50, value: 13433 }, { type: 74, value: 9104 }, { type: 76, value: 640 }],
  battlePoint: { parts: [{ baseAttackPower: 223046.53 }] },
  skills: [{ id: 47210, level: 14, tripods: [1, 2, 1] }, { id: 47220, level: 1, tripods: [] }, { id: 1, level: 9, tripods: [1] }],
  gems: [{ id: 65041080, effects: [{ type: 5, id: 47210, value: 3600 }] }, { id: 65092231, effects: [{ type: 27, id: 47210, value: 1800 }] }],
  engravings: [{ id: 1299, grade: "engrave_grade05", progress: 0 }, { id: 1118, grade: "engrave_grade04", progress: 6 }, { id: 118, grade: "engrave_grade04", progress: 2 }],
  items: [{ slot: "weapon", data: { stats: [{ type: 2, index: 50, value: 3000 }] } }, { slot: "finger1", data: { stats: [{ type: 2, index: 74, value: 155 }, { type: 2, index: 76, value: 240 }] } }, { slot: "finger2", data: { stats: [{ type: 2, index: 76, value: 400 }] } }, { slot: "ability_stone", data: { engravings: [{ id: 118, nodes: 9 }] } }],
  arkPassive: { evolution: [{ id: 1010100, level: 30 }, { id: 1020300, level: 1 }, { id: 1030300, level: 2 }], enlightenment: [{ id: 2470100, level: 1 }] },
  arkGridCores: [{ id: 673005276, gems: [{ id: 40621175, corePoints: 5, opts: [{ id: 2001, level: 4 }] }, { id: 67401025, corePoints: 5, opts: [{ id: 2001, level: 5 }] }] }],
};
const parse = (body: unknown) => {
  const p = parseProfile(body, "Foo");
  if (!p || "redirect" in p) throw new Error("no profile");
  return p;
};
afterEach(() => vi.unstubAllGlobals());
const ctx = { waitUntil: () => {} };

describe("Armory profiles", () => {
  it("has both styles of every class, each with five nodes after it", () => {
    const styles = Object.entries(tables.nodes).filter(([, n]) => n[2] === 0);
    expect(styles.length).toBe(60);
    for (const [id] of styles) expect(parse(page(header, { arkPassive: { enlightenment: [{ id: Number(id), level: 1 }] } })).style?.nodes.length, id).toBe(6);
  });

  it("reads the last raid loadout", () => {
    const p = parse(page(header, { classification: "most_recent_chaos_dungeon" }, raid));
    expect(p).toMatchObject({ name: "Foo", className: "Breaker", server: "Arcturus", ilvl: 1781.67, combatPower: 6786.62, portrait: "v2_b63c975e3bfd2134_15" });
    expect(p.title).toBeTruthy();
    expect(p.stats.map((s) => [s.name, s.value])).toEqual([
      ["Strength", 812253], ["Attack Power", 223047], ["Crit", 1830], ["Specialization", 0], ["Swiftness", 0], ["Prowess", 0],
      ["Crit Rate", 111.04], ["Crit Damage", 206.4], ["Additional Damage", 34.33],
    ]);
    // Where the totals come from, with what isn't known as "Other".
    expect(p.stats.slice(-3).map((s) => s.sources)).toEqual([
      [["Crit stat", 65.49], ["Ark Passive", 24], ["Engravings", 20], ["Rings", 1.55]],
      [["Base", 200], ["Rings", 6.4]],
      [["Weapon", 30], ["Other", 4.33]],
    ]);
    // Skills without tripods, and ones we don't know, are left out.
    expect(p.skills).toHaveLength(1);
    expect(p.skills[0]).toMatchObject({ level: 14, damage: { level: 8, percent: 36 }, cooldown: { level: 7, percent: 18 } });
    expect(p.engravings.at(-1)).toMatchObject({ name: "Grudge", grade: "legendary", slot: 3 });
    expect(p.style?.points[0]).toMatchObject({ name: "Crit", points: 30 });
    expect(p.cores[0]).toMatchObject({ type: "Order", points: 10 });
    expect(p.gridFx).toEqual([["Attack Power", 9, "+0.33%"]]);
  });

  it("copes with a character that has next to nothing", () => {
    expect(parse(page({ class: "bard" }))).toMatchObject({ className: "Bard", ilvl: 0, stats: [], skills: [], cores: [], engravings: [] });
    expect(parseProfile(page(null), "Foo")).toBeNull();
    expect(parse(page({ ...header, portrait: { url: "https://example.com/x.webp" } })).portrait).toBeUndefined();
  });

  it("passes on that lostark.bible is busy, and only loads real portraits", async () => {
    const fetched = vi.fn(async () => new Response("", { status: 429 }));
    vi.stubGlobal("fetch", fetched);
    const get = (q: string) => handleProfile(new Request(`https://x.test/api/profile?${q}`), ctx);
    expect((await get("region=CE&name=Foo")).status).toBe(429);
    expect((await get("region=XX&name=Foo")).status).toBe(400);
    fetched.mockClear();
    expect((await handlePortrait(new Request("https://x.test/api/portrait?id=../../secret"), ctx)).status).toBe(400);
    expect(fetched).not.toHaveBeenCalled();
  });
});
