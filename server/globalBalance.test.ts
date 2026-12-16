import { describe, expect, it } from "vitest";
import { GLOBAL_BALANCE } from "../src/data/globalBalance";
import { MAXROLL_NEWS } from "../src/lib/feeds";
import type { NewsItem } from "../src/lib/news";
import type { KV } from "./api";
import { handleGlobalBalance, updateGlobalBalance, updateReset } from "./globalBalance";

const BASE = "https://www.playlostark.com/en-us";
const POST = `${BASE}/news/articles/crit-the-halls-release-notes`;
const NOTES = `${BASE}/game/releases/crit-the-halls`;
const KR = "https://maxroll.gg/lost-ark/news/kr-balance-patch-november-2026";
const NOW = Date.parse("2026-12-15T18:00:00Z");
const RESET = Date.parse("2026-12-16T10:00:00Z");

const NAMES = ["Wrath", "Trance", "Peacemaker", "Bullseye", "Taijutsu", "Slaughterer", "Reflux", "Judgment", "Punisher", "Control"];
const mx = (url: string, date: string) => `"post_title":"KR Balance Patch","post_date_unix":${Date.parse(date) / 1000},"permalink":"${url}",`;
const list = mx(KR, "2026-11-18T12:00:00Z") + mx(GLOBAL_BALANCE.url, "2026-10-02T12:00:00Z");
const korean = `<article>${NAMES.map((n, i) => `<p>${n}</p><ul><li>Damage to foes +${i + 10}/${i + 30}% → +${i + 12}/${i + 35}%</li></ul>`).join("")}</article>`;
const stub = `<article class="x-articlePane-article"><a href="https://www.playlostark.com/en-us/game/releases/crit-the-halls">here</a></article><div class="x-articlePane-share">`;
/** The same changes as the Korean patch, with every number moved by `off`. */
const notes = (off = 0) =>
  `<div class="ags-ReleaseDetailsPage-articlePane"><p>Downtime will begin on December 16 at 12:00 AM PT.</p>${NAMES.map(
    (n, i) =>
      `<p>Ark Passive: Enlightenment - ${n}</p><ul><li>Before: Damage +${i + 10}/${i + 30}%.</li><li>After: Damage +${i + 12 + off}/${i + 35 + off}%.</li></ul>`,
  ).join("")}</div><div class="ags-ReleaseDetailsPage-articleFooter">`;
const news = [{ title: "Crit the Halls Release Notes", url: POST, date: "2026-12-15" } as NewsItem];

function setup(page = notes()) {
  const map = new Map<string, string>();
  const kv: KV = {
    get: async (k) => map.get(k) ?? null,
    put: async (k, v) => void map.set(k, v),
    delete: async (k) => void map.delete(k),
  };
  const pages: Record<string, string> = { [MAXROLL_NEWS]: list, [KR]: korean, [POST]: stub, [NOTES]: page };
  const getPage = async (u: string) => pages[u] ?? Promise.reject(new Error(`unexpected page ${u}`));
  return {
    pages,
    go: () => updateGlobalBalance({ LAH_KV: kv }, news, { getPage, now: () => NOW }),
    live: async (at: number) => (await handleGlobalBalance({ LAH_KV: kv }, at)).json(),
  };
}

describe("balance patch live on global", () => {
  it("marks the matching Korean patch from the update's weekly reset on", async () => {
    const { go, live } = setup();
    expect(await go()).toBe(POST);
    expect(await live(RESET - 1)).toEqual(GLOBAL_BALANCE);
    expect(await live(RESET)).toEqual({ url: KR, update: "Crit the Halls", date: "Dec 16 2026", link: NOTES });
    expect(await go()).toBeNull();
  });

  it("keeps the current patch when the notes don't match", async () => {
    const { go, live } = setup(notes(40));
    expect(await go()).toBe(POST);
    expect(await live(RESET)).toEqual(GLOBAL_BALANCE);
  });

  it("tries the post again when Maxroll can't be read", async () => {
    const { go, live, pages } = setup();
    pages[MAXROLL_NEWS] = "blocked";
    await expect(go()).rejects.toThrow("Maxroll");
    pages[MAXROLL_NEWS] = list;
    expect(await go()).toBe(POST);
    expect(await live(RESET)).toMatchObject({ url: KR });
  });

  it("finds the weekly reset of the update's day", () => {
    const at = (date: string, text = "") => updateReset(date, text).toISOString();
    expect(at("2026-11-17")).toBe("2026-11-18T10:00:00.000Z");
    expect(at("2026-09-16")).toBe("2026-09-16T10:00:00.000Z");
    expect(at("2026-12-28", "Downtime will begin on January 13 at 12 AM PT")).toBe("2027-01-13T10:00:00.000Z");
  });
});
