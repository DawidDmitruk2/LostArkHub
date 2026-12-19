import { describe, expect, it } from "vitest";
import type { KV } from "./api";
import { handleNotePage, handleSharePage, plainNote, shareSummary, withPreview } from "./sharePage";

const INDEX = `<!doctype html><html><head>
    <meta name="theme-color" content="#0b0d12" />
    <meta name="description" content="Lost Ark Hub" />
    <meta property="og:title" content="Lost Ark Hub" />
    <title>Lost Ark Hub</title>
  </head><body><div id="root"></div></body></html>`;

const group = {
  raidId: "belgardin",
  mode: 1,
  size: 8 as const,
  title: "Static <Wed>",
  when: "Wed 20:00",
  slots: [{ name: "Aurelith", className: "Deadeye", ilvl: 1772 }, { name: "Lyri", className: "Bard", role: "support" as const }, null, null, null, null, null, null],
};

describe("shared group link previews", () => {
  it("summarises one group with its parties, and many groups one per line", () => {
    const one = shareSummary({ groups: [group] });
    expect(one.title).toBe("Static <Wed> · raid group");
    expect(one.description).toBe("⚔ Belgardin Hard (1770) · 🗓 Wed 20:00 · 👥 2/8\nParty 1: Aurelith, Lyri 🛡 · 2 open\nParty 2: no one yet · 4 open");
    const many = shareSummary({ groups: [group, { ...group, title: "", raidId: "serca", mode: 2, size: 4, when: "", slots: [null, null, null, null] }] });
    expect(many.title).toBe("2 raid groups");
    expect(many.description.split("\n")).toEqual(["• Static <Wed> · Belgardin Hard (1770) · Wed 20:00 · 2/8", "• Serca · Serca Nightmare (1740) · 0/4"]);
  });

  it("replaces the page's tags and escapes user text", () => {
    const html = withPreview(INDEX, { title: "A <b>&</b>", description: "line 1\nline 2", url: "https://x/share/abc" });
    expect(html).toContain("<title>A &lt;b&gt;&amp;&lt;/b&gt; · Lost Ark Hub</title>");
    expect(html).toContain('<meta property="og:description" content="line 1&#10;line 2" />');
    expect(html).toContain('<meta name="theme-color" content="#e0b75a" />');
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html.match(/og:title/g)).toHaveLength(1);
    expect(html).not.toContain("#0b0d12");
  });

  it("serves the app page with the preview for a saved share, and the plain page otherwise", async () => {
    const kv: KV = {
      get: async (k) => (k === "share:0123456789ab" ? JSON.stringify({ groups: [group], region: "NA", createdAt: "" }) : null),
      put: async () => undefined,
      delete: async () => undefined,
    };
    const env = { LAH_KV: kv, ASSETS: { fetch: async () => new Response(INDEX, { headers: { "content-type": "text/html; charset=utf-8" } }) } };
    const hit = await (await handleSharePage(new Request("https://x/share/0123456789ab"), env)).text();
    expect(hit).toContain('content="Static &lt;Wed&gt; · raid group"');
    const miss = await (await handleSharePage(new Request("https://x/share/ffffffffffff"), env)).text();
    expect(miss).toBe(INDEX);
  });
});

describe("preview with a picture", () => {
  it("adds og:image as a large card and keeps the text to one line", async () => {
    const kv: KV = {
      get: async (k) => (k === "share:0123456789ab" ? JSON.stringify({ groups: [group], region: "NA", createdAt: "", image: true }) : null),
      put: async () => undefined,
      delete: async () => undefined,
    };
    const env = { LAH_KV: kv, ASSETS: { fetch: async () => new Response(INDEX, { headers: { "content-type": "text/html" } }) } };
    const html = await (await handleSharePage(new Request("https://hub.example/share/0123456789ab"), env)).text();
    expect(html).toContain('<meta property="og:image" content="https://hub.example/api/share/0123456789ab/image.png" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain('<meta property="og:description" content="⚔ Belgardin Hard (1770) · 🗓 Wed 20:00 · 👥 2/8" />');
  });
});

describe("TL;DR note previews", () => {
  it("strips the note formatting", () => {
    expect(plainNote(":: # Big\n---\n\n- **bold** and ++big++\n  - *nested* [map](img:abc)\n-# small [site](https://x.y)")).toBe("Big\n• bold and big\n  • nested map\nsmall site");
  });

  it("previews the linked note, and serves the plain page otherwise", async () => {
    const kv: KV = {
      get: async (k) => (k === "tldr" ? JSON.stringify({ notes: [{ id: "n1", title: "Patch <1>", body: "## Hi\n- there", updatedAt: "" }] }) : null),
      put: async () => undefined,
      delete: async () => undefined,
    };
    const env = { LAH_KV: kv, ASSETS: { fetch: async () => new Response(INDEX, { headers: { "content-type": "text/html" } }) } };
    const get = async (q: string) => (await handleNotePage(new Request(`https://x/news/tldr${q}`), env)).text();
    const hit = await get("?note=n1");
    expect(hit).toContain('<meta property="og:title" content="Patch &lt;1&gt;" />');
    expect(hit).toContain('<meta property="og:description" content="Hi&#10;• there" />');
    expect(await get("?note=gone")).toBe(INDEX);
    expect(await get("")).toBe(INDEX);
  });
});
