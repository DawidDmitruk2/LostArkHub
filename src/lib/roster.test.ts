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
        { id: 3, name: 8, class: 9, ilvl: 10 },
        "Main",
        "demonic",
        1805,
      ],
      uses: { parent: 1 },
    },
  ],
};

describe("parseRoster", () => {
  it("resolves members, maps class ids and sorts by item level", () => {
    expect(parseRoster(sample)).toEqual({
      members: [
        { name: "Main", className: "Shadowhunter", ilvl: 1805 },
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
