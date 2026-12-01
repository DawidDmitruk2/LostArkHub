import { describe, expect, it } from "vitest";
import { fetchRoster, parseRoster } from "./roster";

const sample = {
  type: "data",
  nodes: [
    { type: "data", data: [{ userData: -1 }], uses: {} },
    { type: "data", data: [{ header: -1, redirectedFrom: 1, suggestions: 2 }, null, []], uses: { params: ["region", "name"] } },
    {
      type: "data",
      data: [
        { roster: 1 },
        [2, 7],
        { id: 3, name: 4, class: 5, ilvl: 6 },
        1,
        "Alt",
        "devil_hunter_female",
        1701.6666,
        { id: 3, name: 8, class: 9, ilvl: 10, combatPower: 11, combatPowerIsEstimate: 13 },
        "Main",
        "demonic",
        1805,
        { id: 12, score: 14 },
        2,
        true,
        3758.78,
      ],
      uses: { parent: 1 },
    },
  ],
};

describe("parseRoster", () => {
  it("resolves members, maps class ids and sorts by item level", () => {
    expect(parseRoster(sample)).toEqual({
      members: [
        { name: "Main", className: "Shadowhunter", ilvl: 1805, combatPower: { score: 3758.78, support: true, estimate: true } },
        { name: "Alt", className: "Gunslinger", ilvl: 1701.6666 },
      ],
    });
  });

  it("reports redirects", () => {
    expect(parseRoster({ type: "redirect", status: 301, location: "/character/NA/Main" })).toEqual({ redirect: "/character/NA/Main" });
  });

  it("follows the capitalisation redirect", async () => {
    const urls: string[] = [];
    const f = (async (url: string) => {
      urls.push(url);
      const body = urls.length === 1 ? { type: "redirect", location: "/character/NA/Main" } : sample;
      return new Response(JSON.stringify(body));
    }) as typeof fetch;
    const members = await fetchRoster("NA", "main", f);
    expect(members.map((m) => m.name)).toEqual(["Main", "Alt"]);
    expect(urls).toEqual([
      "https://lostark.bible/character/NA/main/roster/__data.json",
      "https://lostark.bible/character/NA/Main/roster/__data.json",
    ]);
  });
});

describe("parsePastedRoster", () => {
  it("reads names and item levels from copied roster page text", async () => {
    const { parsePastedRoster } = await import("./roster");
    const text = "Roster\nMira\n1805\n≈9743.67\nLast updated 2 hours ago\nMïrà\t1780\t≈7542.34\nDragunovya\n1750.83\n≈5376.84\nMira\n1805\nGot feedback? Join the\nSettings";
    expect(parsePastedRoster(text)).toEqual([
      { name: "Mira", className: "", ilvl: 1805 },
      { name: "Mïrà", className: "", ilvl: 1780 },
      { name: "Dragunovya", className: "", ilvl: 1750.83 },
    ]);
    expect(parsePastedRoster("nothing useful here")).toEqual([]);
  });
});

describe("combat power per role", () => {
  it("reads the current role and the best score per role from a character page", async () => {
    const { parseCharacterCp } = await import("./roster");
    const encode = (root: unknown): unknown[] => {
      const out: unknown[] = [];
      const put = (v: unknown): number => {
        const i = out.length;
        out.push(null);
        if (Array.isArray(v)) out[i] = v.map(put);
        else if (v && typeof v === "object") out[i] = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)]));
        else out[i] = v;
        return i;
      };
      put(root);
      return out;
    };
    const body = {
      nodes: [
        { data: encode({ header: { combatPower: { id: 2, score: 1812.72 }, maxCombatPower: { id: 1, score: 3758.78 } } }) },
        { data: encode({ loadouts: [{ combatPower: { id: 2, score: 1900 } }, { combatPower: { id: 1, score: 3000 } }] }) },
      ],
    };
    expect(parseCharacterCp(body)).toEqual({ cpByRole: { dps: 3758.78, support: 1900 }, role: "support" });
    expect(parseCharacterCp({ nodes: [] })).toBeNull();
  });
});

describe("single character lookup", () => {
  const encode = (root: unknown): unknown[] => {
    const out: unknown[] = [];
    const put = (v: unknown): number => {
      const i = out.length;
      out.push(null);
      if (Array.isArray(v)) out[i] = v.map(put);
      else if (v && typeof v === "object") out[i] = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)]));
      else out[i] = v;
      return i;
    };
    put(root);
    return out;
  };

  it("follows the capitalisation redirect and reads class, item level and per-role combat power", async () => {
    const { fetchCharacter } = await import("./roster");
    const urls: string[] = [];
    const f = (async (url: string) => {
      urls.push(url);
      if (url.includes("/bardy/")) return new Response(JSON.stringify({ type: "redirect", location: "/character/NA/Bardy" }));
      return new Response(
        JSON.stringify({ nodes: [{ data: encode({ header: { class: "bard", ilvl: 1745.83, combatPower: { id: 2, score: 1812.72 }, maxCombatPower: { id: 1, score: 3758.78 } } }) }] }),
      );
    }) as typeof fetch;
    expect(await fetchCharacter("NA", "bardy", f)).toEqual({
      name: "Bardy",
      className: "Bard",
      ilvl: 1745.83,
      combatPower: { score: 1812.72, support: true },
      cpByRole: { support: 1812.72, dps: 3758.78 },
      role: "support",
    });
    expect(urls[1]).toBe("https://lostark.bible/character/NA/Bardy/__data.json");
  });

  it("returns null for a character lostark.bible doesn't know", async () => {
    const { fetchCharacter } = await import("./roster");
    const f = (async () => new Response(JSON.stringify({ nodes: [{ data: encode({ header: null }) }] }))) as unknown as typeof fetch;
    expect(await fetchCharacter("NA", "Nobody", f)).toBeNull();
  });
});
