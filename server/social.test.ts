import { describe, expect, it } from "vitest";
import { COOKIE, handleMe, type Env, type KV } from "./api";
import type { GoogleUser } from "./google";
import { DEFAULT_BUILDS } from "../src/data/classes";
import { CODEX } from "../src/data/codex";
import { handleFriends, handleGuides, handleNewsTldr, handlePages, handleRaidGuides, handleTldr, handleTldrImage } from "./social";

const ORIGIN = "https://hub.example";

class MemKV implements KV {
  map = new Map<string, string>();
  async get(k: string) {
    return this.map.get(k) ?? null;
  }
  async put(k: string, v: string) {
    this.map.set(k, v);
  }
  async delete(k: string) {
    this.map.delete(k);
  }
}

const user = (sub: string, over: Partial<GoogleUser> = {}): GoogleUser => ({
  sub,
  email: `${sub}@example.com`,
  name: `Player ${sub}`,
  picture: "",
  emailVerified: true,
  ...over,
});

const sid = (sub: string) => sub.padEnd(64, "0").replace(/[^0-9a-f]/g, "a");

async function setup(users: GoogleUser[], extra: Partial<Env> = {}) {
  const kv = new MemKV();
  for (const u of users) await kv.put(`session:${sid(u.sub)}`, JSON.stringify({ user: u, created: 0 }));
  const env: Env = { LAH_KV: kv, GOOGLE_CLIENT_ID: "client", ...extra };
  return { kv, env };
}

function req(path: string, as: GoogleUser | null, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("origin", ORIGIN);
  if (as) headers.set("cookie", `${COOKIE}=${sid(as.sub)}`);
  return new Request(ORIGIN + path, { ...init, headers });
}

let n = 0;
const deps = { newId: () => (++n).toString(16).padEnd(64, "7") };

describe("friends API", () => {
  const a = user("a1");
  const b = user("b2");

  it("requires sign-in", async () => {
    const { env } = await setup([]);
    expect((await handleFriends(req("/api/friends", null), env, deps)).status).toBe(401);
  });

  it("gives each user a stable 8-character code", async () => {
    const { env } = await setup([a]);
    const first = await (await handleFriends(req("/api/friends", a), env, deps)).json();
    const again = await (await handleFriends(req("/api/friends", a), env, deps)).json();
    expect(first.code).toMatch(/^[A-Z2-9]{8}$/);
    expect(again.code).toBe(first.code);
    expect(first.friends).toEqual([]);
  });

  it("adds a friend by code and shows their planner, but not their email", async () => {
    const { env, kv } = await setup([a, b]);
    const bCode = (await (await handleFriends(req("/api/friends", b), env, deps)).json()).code;
    await kv.put(`data:${b.sub}`, JSON.stringify({ data: { planner: { version: 2 }, builds: [] }, updatedAt: "2026-11-30T00:00:00.000Z" }));

    const add = await handleFriends(req("/api/friends", a, { method: "POST", body: JSON.stringify({ code: bCode.toLowerCase() }) }), env, deps);
    expect(add.status).toBe(200);
    const body = await add.json();
    expect(body.friends).toEqual([{ code: bCode, name: "", picture: "", planner: { version: 2 }, updatedAt: "2026-11-30T00:00:00.000Z" }]);
    expect(JSON.stringify(body)).not.toContain(b.email);

    // Adding twice keeps one entry; removing drops it.
    await handleFriends(req("/api/friends", a, { method: "POST", body: JSON.stringify({ code: bCode }) }), env, deps);
    expect((await (await handleFriends(req("/api/friends", a), env, deps)).json()).friends).toHaveLength(1);
    const del = await handleFriends(req(`/api/friends?code=${bCode}`, a, { method: "DELETE" }), env, deps);
    expect((await del.json()).friends).toEqual([]);
  });

  it("rejects unknown codes, your own code and cross-site writes", async () => {
    const { env } = await setup([a]);
    const own = (await (await handleFriends(req("/api/friends", a), env, deps)).json()).code;
    const post = (code: string) => handleFriends(req("/api/friends", a, { method: "POST", body: JSON.stringify({ code }) }), env, deps);
    expect((await post("ZZZZZZZZ")).status).toBe(404);
    expect((await post(own)).status).toBe(400);
    expect((await post("abc")).status).toBe(400);
    const cross = new Request(`${ORIGIN}/api/friends`, {
      method: "POST",
      body: JSON.stringify({ code: "ZZZZZZZZ" }),
      headers: { origin: "https://evil.example", cookie: `${COOKIE}=${sid(a.sub)}` },
    });
    expect((await handleFriends(cross, env, deps)).status).toBe(403);
  });
});

describe("TL;DR API", () => {
  const owner = user("o1", { email: "Owner@Example.com" });
  const other = user("x9");
  const unverified = user("u5", { email: "owner@example.com", emailVerified: false });
  const notes = [{ id: "n1", title: "Gold", body: "Run Serca https://example.com", publishedAt: "2026-12-04T12:00:00.000Z", updatedAt: "" }];

  it("anyone can read; only verified ADMIN_EMAILS can write", async () => {
    const { env } = await setup([owner, other, unverified], { ADMIN_EMAILS: "owner@example.com, someone@else.com" });
    const read = await (await handleTldr(req("/api/tldr", null), env)).json();
    expect(read).toEqual({ notes: [], updatedAt: null, canEdit: false });

    const put = (as: GoogleUser) => handleTldr(req("/api/tldr", as, { method: "PUT", body: JSON.stringify({ notes }) }), env, { now: () => 0 });
    expect((await put(other)).status).toBe(403);
    expect((await put(unverified)).status).toBe(403);
    const ok = await put(owner);
    expect(ok.status).toBe(200);

    const after = await (await handleTldr(req("/api/tldr", other), env)).json();
    expect(after.notes).toEqual([{ ...notes[0], updatedAt: "1970-01-01T00:00:00.000Z" }]);
    expect(after.canEdit).toBe(false);
    expect((await (await handleTldr(req("/api/tldr", owner), env)).json()).canEdit).toBe(true);
    expect((await (await handleMe(req("/api/auth/me", owner), env)).json()).user.admin).toBe(true);
    expect((await (await handleMe(req("/api/auth/me", other), env)).json()).user.admin).toBe(false);
  });

  it("allows notes up to 20,000 characters and 50 images", async () => {
    const { env } = await setup([owner], { ADMIN_EMAILS: "owner@example.com" });
    const images = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i.toString(16).padStart(32, "0") }));
    const put = (note: object) =>
      handleTldr(req("/api/tldr", owner, { method: "PUT", body: JSON.stringify({ notes: [{ id: "n1", title: "Long", ...note }] }) }), env);
    expect((await put({ body: "a".repeat(20_000), images: images(50) })).status).toBe(200);
    expect((await put({ body: "a".repeat(20_001) })).status).toBe(400);
    expect((await put({ body: "", images: images(51) })).status).toBe(400);
  });

  it("validates the notes", async () => {
    const { env } = await setup([owner], { ADMIN_EMAILS: "owner@example.com" });
    const put = (body: unknown) => handleTldr(req("/api/tldr", owner, { method: "PUT", body: JSON.stringify(body) }), env);
    expect((await put({ notes: [{ id: "", title: "x", body: "" }] })).status).toBe(400);
    expect((await put({ notes: "nope" })).status).toBe(400);
  });

  it("is read-only with no admins configured", async () => {
    const { env } = await setup([owner]);
    expect((await handleTldr(req("/api/tldr", owner, { method: "PUT", body: JSON.stringify({ notes }) }), env)).status).toBe(403);
  });
});

describe("TL;DR images", () => {
  const owner = user("o1", { email: "owner@example.com" });
  const other = user("x9");
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
  const upload = (as: GoogleUser, env: Env, type = "image/png", body: BodyInit = png) =>
    handleTldrImage(req("/api/tldr/images", as, { method: "POST", body, headers: { "content-type": type } }), env, { newId: () => "ab".repeat(32) });

  it("only the owner can upload; anyone can view", async () => {
    const { env } = await setup([owner, other], { ADMIN_EMAILS: "owner@example.com" });
    expect((await upload(other, env)).status).toBe(403);
    expect((await upload(owner, env, "text/html")).status).toBe(415);
    const res = await upload(owner, env);
    expect(res.status).toBe(201);
    const { id, url } = await res.json();
    expect(id).toMatch(/^[0-9a-f]{32}$/);

    const img = await handleTldrImage(req(url, null), env);
    expect(img.headers.get("content-type")).toBe("image/png");
    expect(img.headers.get("cache-control")).toContain("immutable");
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(png);
    expect((await handleTldrImage(req("/api/tldr/images/" + "0".repeat(32), null), env)).status).toBe(404);
    expect((await handleTldrImage(req("/api/tldr/images/../tldr", null), env)).status).toBe(404);
  });

  it("takes GIFs up to 8 MB and other images up to 5 MB", async () => {
    const { env } = await setup([owner], { ADMIN_EMAILS: "owner@example.com" });
    const gif = (size: number) => Object.assign(new Uint8Array(size), { 0: 71, 1: 73, 2: 70, 3: 56 }); // "GIF8"
    expect((await upload(owner, env, "image/gif", gif(8_000_000))).status).toBe(201);
    expect((await upload(owner, env, "image/gif", gif(8_000_001))).status).toBe(413);
    // The GIF allowance needs a real GIF, and other types keep 5 MB.
    expect((await upload(owner, env, "image/gif", new Uint8Array(2_000_000))).status).toBe(415);
    expect((await upload(owner, env, "image/png", Object.assign(new Uint8Array(5_000_001), png))).status).toBe(413);
  });

  it("rejects images over the size limit", async () => {
    const { env } = await setup([owner], { ADMIN_EMAILS: "owner@example.com" });
    expect((await upload(owner, env, "image/png", new Uint8Array(5_000_001))).status).toBe(413);
  });

  it("keeps images on notes and deletes them once no note uses them", async () => {
    const { env, kv } = await setup([owner], { ADMIN_EMAILS: "owner@example.com" });
    const { id } = await (await upload(owner, env)).json();
    const put = (notes: unknown) => handleTldr(req("/api/tldr", owner, { method: "PUT", body: JSON.stringify({ notes }) }), env);
    expect((await put([{ id: "n1", title: "t", body: "[map](img:" + id + ")", images: [{ id }] }])).status).toBe(200);
    expect((await (await handleTldr(req("/api/tldr", null), env)).json()).notes[0].images).toEqual([{ id }]);
    expect(kv.map.has(`tldrimg:${id}`)).toBe(true);
    expect((await put([{ id: "n1", title: "t", body: "", images: [{ id: "bad" }] }])).status).toBe(400);
    await put([{ id: "n1", title: "t", body: "" }]);
    expect(kv.map.has(`tldrimg:${id}`)).toBe(false);
  });
});

describe("Guides API", () => {
  const owner = user("o1", { email: "owner@example.com" });
  const other = user("x9");
  const sections = [{ title: "Tools", links: [{ title: "Logs", blurb: "Clear logs", url: "https://lostark.nexus/logs" }] }];

  it("anyone can read; only the owner can save, and only http(s) links", async () => {
    const { env } = await setup([owner, other], { ADMIN_EMAILS: "owner@example.com" });
    expect(await (await handleGuides(req("/api/guides", null), env)).json()).toEqual({ sections: null, updatedAt: null, canEdit: false });

    const put = (as: GoogleUser, body: unknown) => handleGuides(req("/api/guides", as, { method: "PUT", body: JSON.stringify(body) }), env, { now: () => 0 });
    expect((await put(other, { sections })).status).toBe(403);
    expect((await put(owner, { sections: [{ title: "X", links: [{ title: "Bad", url: "javascript:alert(1)" }] }] })).status).toBe(400);
    expect((await put(owner, { sections })).status).toBe(200);

    const read = await (await handleGuides(req("/api/guides", owner), env)).json();
    expect(read).toEqual({ sections, updatedAt: new Date(0).toISOString(), canEdit: true });
  });

  it("keeps the Part 1 and Part 2 lists apart", async () => {
    const { env } = await setup([owner], { ADMIN_EMAILS: "owner@example.com" });
    const read = async (path: string) => (await (await handleGuides(req(path, null), env)).json()).sections;
    expect((await handleGuides(req("/api/guides?set=part2", owner, { method: "PUT", body: JSON.stringify({ sections }) }), env)).status).toBe(200);
    expect(await read("/api/guides?set=part2")).toEqual(sections);
    expect(await read("/api/guides")).toBeNull();
  });
});

describe("Class builds and Codex API", () => {
  const owner = user("o1", { email: "owner@example.com" });
  const other = user("x9");
  const put = (env: Env, as: GoogleUser | null, page: string, content: unknown) =>
    handlePages(req(`/api/pages?page=${page}`, as, { method: "PUT", body: JSON.stringify({ content }) }), env, { now: () => 0 });
  const read = async (env: Env, page: string, as: GoogleUser | null = null) => (await handlePages(req(`/api/pages?page=${page}`, as), env)).json();

  it("the built-in content saves and reads back unchanged, each page on its own", async () => {
    const { env } = await setup([owner], { ADMIN_EMAILS: "owner@example.com" });
    expect(await read(env, "builds")).toEqual({ content: null, updatedAt: null, canEdit: false });
    expect((await put(env, owner, "builds", DEFAULT_BUILDS)).status).toBe(200);
    expect(await read(env, "builds", owner)).toEqual({ content: DEFAULT_BUILDS, updatedAt: new Date(0).toISOString(), canEdit: true });
    expect((await read(env, "codex")).content).toBeNull();
    expect((await put(env, owner, "codex", { items: CODEX })).status).toBe(200);
    expect((await read(env, "codex")).content).toEqual({ items: CODEX });
  });

  it("only the owner can save, and bad entries are refused", async () => {
    const { env, kv } = await setup([owner, other], { ADMIN_EMAILS: "owner@example.com" });
    const item = CODEX[0];
    const cls = DEFAULT_BUILDS.classes[0];
    expect((await put(env, other, "codex", { items: [item] })).status).toBe(403);
    expect((await put(env, null, "codex", { items: [item] })).status).toBe(403);
    expect((await put(env, owner, "secrets", { items: [item] })).status).toBe(404);
    expect((await put(env, owner, "constructor", {})).status).toBe(404);
    for (const bad of [{ icon: "../x" }, { name: " " }, { sources: [] }, { href: "javascript:alert(1)" }, { use: "x".repeat(401) }])
      expect((await put(env, owner, "codex", { items: [{ ...item, ...bad }] })).status, JSON.stringify(bad).slice(0, 40)).toBe(400);
    for (const bad of [{ url: "javascript:alert(1)" }, { specs: [] }, { name: "" }])
      expect((await put(env, owner, "builds", { ...DEFAULT_BUILDS, classes: [{ ...cls, ...bad }] })).status).toBe(400);
    expect((await put(env, owner, "builds", { ...DEFAULT_BUILDS, videos: [{ id: "a/../b", title: "x", by: "" }] })).status).toBe(400);
    expect([...kv.map.keys()].some((k) => k.startsWith("page:"))).toBe(false);
  });
});

describe("Raid guide text API", () => {
  const owner = user("o1", { email: "owner@example.com" });
  const other = user("x9");
  const text = {
    general: ["Revives are limited", "  "],
    nightmareGeneral: ["Item level 1780"],
    gates: [{ name: "Gate 1", boss: "Boss", bossType: " Demon ", weakness: "Holy", hard: [{ at: "x100", name: "Wipe", tip: "Dodge" }, { name: "", tip: "" }], nightmare: ["Faster"] }],
  };

  it("anyone reads edits; only the owner saves or resets a guide", async () => {
    const { env } = await setup([owner, other], { ADMIN_EMAILS: "owner@example.com" });
    const put = (as: GoogleUser, body: unknown) => handleRaidGuides(req("/api/raidguides", as, { method: "PUT", body: JSON.stringify(body) }), env, { now: () => 0 });
    expect((await put(other, { slug: "serca", text })).status).toBe(403);
    expect((await put(owner, { slug: "../x", text })).status).toBe(400);
    expect((await put(owner, { slug: "serca", text: { ...text, general: ["x".repeat(700)] } })).status).toBe(400);
    expect((await put(owner, { slug: "serca", text: { ...text, gates: [{ ...text.gates[0], weakness: "x".repeat(41) }] } })).status).toBe(400);
    expect((await put(owner, { slug: "serca", text })).status).toBe(200);
    const read = await (await handleRaidGuides(req("/api/raidguides", null), env)).json();
    // Blank lines and empty mechanics are dropped.
    expect(read.guides.serca).toEqual({
      general: ["Revives are limited"],
      nightmareGeneral: ["Item level 1780"],
      gates: [{ name: "Gate 1", boss: "Boss", bossType: "Demon", weakness: "Holy", hard: [{ at: "x100", name: "Wipe", tip: "Dodge" }], nightmare: ["Faster"] }],
    });
    expect(read.canEdit).toBe(false);
    expect((await put(owner, { slug: "serca", text: null })).status).toBe(200);
    expect((await (await handleRaidGuides(req("/api/raidguides", null), env)).json()).guides).toEqual({});
  });
});

describe("News TL;DR API", () => {
  const owner = user("o1", { email: "owner@example.com" });
  const other = user("x9");
  const url = "https://www.playlostark.com/en-us/news/articles/part-2-changes-gear-growth-systems";

  it("anyone reads edits; only the owner saves or resets one", async () => {
    const { env } = await setup([owner, other], { ADMIN_EMAILS: "owner@example.com" });
    const put = (as: GoogleUser, body: unknown) => handleNewsTldr(req("/api/newstldr", as, { method: "PUT", body: JSON.stringify(body) }), env, { now: () => 0 });
    const tldr = { sections: [{ heading: " Big picture ", points: ["One", "  "] }, { heading: "Empty", points: [] }] };
    expect((await put(other, { url, tldr })).status).toBe(403);
    expect((await put(owner, { url: "https://evil.example/x", tldr })).status).toBe(400);
    expect((await put(owner, { url, tldr: { sections: [{ heading: "x", points: ["y".repeat(801)] }] } })).status).toBe(400);
    expect((await put(owner, { url, tldr: { sections: [] } })).status).toBe(400);
    expect((await put(owner, { url, tldr })).status).toBe(200);
    const read = await (await handleNewsTldr(req("/api/newstldr", null), env)).json();
    expect(read.tldrs[url]).toEqual({ sections: [{ heading: "Big picture", points: ["One"] }] });
    expect(read.canEdit).toBe(false);
    expect((await put(owner, { url, tldr: null })).status).toBe(200);
    expect((await (await handleNewsTldr(req("/api/newstldr", null), env)).json()).tldrs).toEqual({});
  });
});
