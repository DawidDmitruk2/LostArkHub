import { afterEach, describe, expect, it, vi } from "vitest";
import { CLASSES } from "../src/data/classes";
import { MAX_PROFILES, fetchOfficialRoster, officialClassName, parseSiblings } from "../src/lib/officialApi";
import { handleOfficialCharacter, handleOfficialRoster } from "./officialRoster";

const sib = (CharacterName: string, ServerName: string, ItemAvgLevel: string, CharacterClassName = "바드") => ({ ServerName, CharacterName, CharacterLevel: 70, CharacterClassName, ItemAvgLevel });
const ROSTER = [sib("Alt", "Inanna", "1,700.00", "Tracer"), sib("Main", "Inanna", "1,765.83"), sib("Euro", "Elpon", "1,790.00"), sib("Kr", "루페온", "1,800.00")];

/** A fake API: siblings for everyone, and each character's profile with combat power. */
const api = (over: (url: string) => Response | null = () => null) =>
  vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = decodeURIComponent(String(input));
    expect(new Headers(init?.headers).get("authorization")).toBe("bearer KEY");
    const special = over(url);
    if (special) return special;
    if (url.endsWith("/siblings")) return Response.json(ROSTER);
    const c = ROSTER.find((r) => url.endsWith(`/armories/characters/${r.CharacterName}/profiles`));
    return Response.json(c ? { ...c, CombatPower: "3,412.55" } : null);
  });

const ctx = { waitUntil: () => {} };
const req = (path: string) => new Request(`https://site.test/api/${path}`);
afterEach(() => vi.unstubAllGlobals());

describe("official API (prepared, not connected)", () => {
  it("maps Korean class names onto every class the site knows", () => {
    expect(officialClassName("바드")).toBe("Bard");
    expect(officialClassName("Tracer")).toBe("Tracer");
    const korean = ["버서커", "디스트로이어", "워로드", "홀리나이트", "슬레이어", "발키리", "가디언나이트", "아르카나", "서머너", "바드", "소서리스", "배틀마스터", "인파이터", "기공사", "창술사", "스트라이커", "브레이커", "블레이드", "데모닉", "리퍼", "소울이터", "호크아이", "데빌헌터", "블래스터", "스카우터", "건슬링어", "트레이서", "도화가", "기상술사", "환수사", "차원술사"];
    expect(korean.map(officialClassName).sort()).toEqual(CLASSES.map((c) => c.name).sort());
  });

  it("reads siblings, and treats an empty answer as nobody", () => {
    expect(parseSiblings(ROSTER)[1]).toEqual({ name: "Euro", className: "Bard", ilvl: 1790, server: "Elpon" });
    expect(parseSiblings(null)).toEqual([]);
  });

  it("returns only the chosen region, never Korean characters, with combat power", async () => {
    const members = await fetchOfficialRoster("NA", "Main", "KEY", api());
    expect(members).toEqual([
      { name: "Main", className: "Bard", ilvl: 1765.83, combatPower: { score: 3412.55 } },
      { name: "Alt", className: "Tracer", ilvl: 1700, combatPower: { score: 3412.55 } },
    ]);
  });

  it("caps the combat power requests and stops when the quota runs out", async () => {
    const many = Array.from({ length: 30 }, (_, i) => sib(`C${i}`, "Inanna", "1,700"));
    const f = api((u) => (u.endsWith("/siblings") ? Response.json(many) : null));
    expect(await fetchOfficialRoster("NA", "C0", "KEY", f)).toHaveLength(30);
    expect(f).toHaveBeenCalledTimes(1 + MAX_PROFILES);
    const limited = api((u) => (u.endsWith("/siblings") ? Response.json(many) : new Response("", { status: 429 })));
    expect(await fetchOfficialRoster("NA", "C0", "KEY", limited)).toHaveLength(30);
    expect(limited.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it("handlers answer in the shapes the planner already reads", async () => {
    vi.stubGlobal("fetch", api());
    const env = { LOSTARK_API_KEY: "KEY" };
    const roster = await handleOfficialRoster(req("roster?region=na&name=Main"), env, ctx);
    expect(await roster.json()).toMatchObject({ region: "NA", name: "Main", members: [{ name: "Main" }, { name: "Alt" }] });
    const one = await handleOfficialCharacter(req("character?region=CE&name=Euro"), env, ctx);
    expect(await one.json()).toMatchObject({ region: "CE", character: { name: "Euro", ilvl: 1790 } });
    expect((await handleOfficialCharacter(req("character?region=NA&name=Kr"), env, ctx)).status).toBe(404);
    expect((await handleOfficialRoster(req("roster?region=XX&name=Main"), env, ctx)).status).toBe(400);
    expect((await handleOfficialRoster(req("roster?region=NA&name=Main"), {}, ctx)).status).toBe(503);
  });

  it("explains a refused key and maintenance", async () => {
    for (const [status, text] of [[401, "key"], [503, "maintenance"]] as const) {
      vi.stubGlobal("fetch", api(() => new Response("", { status })));
      const res = await handleOfficialRoster(req("roster?region=NA&name=Main"), { LOSTARK_API_KEY: "KEY" }, ctx);
      expect(res.status).toBe(502);
      expect(((await res.json()) as { error: string }).error).toContain(text);
    }
  });
});
