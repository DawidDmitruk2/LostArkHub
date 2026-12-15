import { describe, expect, it, vi } from "vitest";
import { AUTO_TLDR_KEY, dropUnknownNumbers, updateAutoTldrs, type Ai } from "./autoTldr";
import type { KV } from "./api";
import { handleNewsTldr } from "./social";

const BASE = "https://www.playlostark.com/en-us";
const POST = `${BASE}/news/articles/new-patch-release-notes`;
const NOTES = `${BASE}/game/releases/new-patch`;
const NOW = Date.parse("2026-12-20T12:00:00Z");

const list = `<div class="ags-SlotModule ags-SlotModule--blog "><a href="/en-us/news/articles/new-patch-release-notes">
  <span class="ags-SlotModule-contentContainer-heading">New Patch</span><span class="ags-SlotModule-contentContainer-date">December 19, 2026</span></a></div>`;
const stub = `<article class="x-articlePane-article"><p>Read <a href="https://playlostark.com/en-us/game/releases/new-patch">here</a></p></article><div class="x-articlePane-share">`;
const notes = (words: number) =>
  `<div class="ags-ReleaseDetailsPage-articlePane"><h2>Raid</h2><ul><li><p>Item Level 1,730</p></li></ul><p>${"word ".repeat(words)}</p></div><div class="ags-ReleaseDetailsPage-articleFooter">`;
const answer = "## The big picture\n- A new raid.\n## Raid\n- Needs 1730.\n- Gives 999 gold.\n- Needs a key.";
const say = (content: string) => ({ choices: [{ message: { content } }] });

function setup(words = 600, reply: (system: string) => unknown = (system) => say(system.includes("fact-check") ? "WRONG: 3" : answer)) {
  const map = new Map<string, string>();
  const kv: KV = {
    get: async (k) => map.get(k) ?? null,
    put: async (k, v) => void map.set(k, v),
    delete: async (k) => void map.delete(k),
  };
  const run = vi.fn<Ai["run"]>(async (_model, input) => reply((input.messages as { content: string }[])[0].content));
  const pages: Record<string, string> = { [`${BASE}/news`]: list, [POST]: stub, [NOTES]: notes(words) };
  const go = (now = NOW) => updateAutoTldrs({ LAH_KV: kv, AI: { run } }, { getPage: async (u) => pages[u], now: () => now });
  return { kv, run, go, state: () => JSON.parse(map.get(AUTO_TLDR_KEY)!) };
}

describe("automatic TL;DRs", () => {
  it("summarises the linked full notes once and serves the result", async () => {
    const { kv, run, go } = setup();
    expect(await go()).toBe(POST);
    expect(JSON.stringify(run.mock.calls[0][1])).toContain("Item Level 1,730");
    const body = await (await handleNewsTldr(new Request("https://x/api/newstldr"), { LAH_KV: kv })).json();
    expect(body.auto[POST]).toEqual({
      sections: [
        { heading: "The big picture", points: ["A new raid."] },
        { heading: "Raid", points: ["Needs 1730."] },
      ],
      source: { url: NOTES, label: "Full release notes" },
    });
    expect(await go()).toBeNull();
    expect(run).toHaveBeenCalledTimes(2); // summary + fact-check
  });

  it("skips short posts and old posts", async () => {
    const short = setup(20);
    await short.go();
    expect(short.state().skipped).toEqual([POST]);
    expect(short.run).not.toHaveBeenCalled();
    expect(await setup().go(NOW + 60 * 86_400_000)).toBeNull();
  });

  it("waits before retrying a failed post", async () => {
    const { run, go, state } = setup(600, () => {
      throw new Error("out of quota");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await go();
    expect(state().failed[POST]).toBe(NOW);
    expect(await go(NOW + 3_600_000)).toBeNull();
    expect(await go(NOW + 13 * 3_600_000)).toBe(POST);
    expect(run).toHaveBeenCalledTimes(4); // each time tried twice
  });

  it("drops points with numbers the source doesn't have", () => {
    const t = { sections: [{ heading: "A", points: ["20,000 gold", "20 gold"] }, { heading: "B", points: ["7 days"] }] };
    expect(dropUnknownNumbers(t, "Get 20000 Gold.")).toEqual({ sections: [{ heading: "A", points: ["20,000 gold"] }] });
    expect(dropUnknownNumbers(t, "Over seven days.")).toEqual({ sections: [{ heading: "B", points: ["7 days"] }] });
  });
});
