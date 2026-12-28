import { afterEach, describe, expect, it, vi } from "vitest";
import snapshot from "../../src/data/maxroll-balance-snapshot.json";
import { MAXROLL_NEWS } from "../../src/lib/feeds";
import { balance } from "./feeds";

const ARTICLE = `"post_title":"KR Balance Patch - Test","post_date_unix":1700000000,"permalink":"https://maxroll.gg/lost-ark/news/kr-balance-patch-test"`;

const NOTICE = (id: number, date: string) => `<a href="/News/Notice/Views/${id}?page=1"><div class="list__category"><span>공지</span></div>
<span class="list__title">업데이트 내역 안내</span><span data-utc="${date}"></span></a>`;

async function run(maxroll: () => Response, stove: () => Response) {
  vi.stubGlobal("fetch", async (url: string) => (String(url).includes("maxroll.gg") ? maxroll() : stove()));
  const res = await balance({ request: new Request("https://hub.example/api/balance"), waitUntil: () => {} });
  return (await res.json()).items as { url: string; source: string }[];
}

afterEach(() => vi.unstubAllGlobals());

describe("/api/balance", () => {
  it("links known patches to Maxroll even when Maxroll blocks this server", async () => {
    const items = await run(
      () => new Response("blocked", { status: 403 }),
      () => new Response(NOTICE(1, snapshot.items[0].date)),
    );
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((p) => p.source === "maxroll" && p.url.startsWith("https://maxroll.gg/"))).toBe(true);
  });

  it("links a newer patch to Maxroll's news page when Maxroll can't be read", async () => {
    const items = await run(
      () => new Response("blocked", { status: 403 }),
      () => new Response(NOTICE(99999, "2099-01-01T00:00:00Z")),
    );
    expect(items[0]).toMatchObject({ source: "maxroll", url: MAXROLL_NEWS });
  });

  it("falls back to the translated Korean notice only for a patch newer than every Maxroll article", async () => {
    const items = await run(
      () => new Response(ARTICLE),
      () => new Response(NOTICE(99999, "2099-01-01T00:00:00Z") + NOTICE(1, "2020-01-01T00:00:00Z")),
    );
    expect(items[0]).toMatchObject({ source: "korea" });
    expect(items[0].url).toContain("translate.google.com");
    expect(items.slice(1).every((p) => p.source === "maxroll")).toBe(true);
  });
});
