import { describe, expect, it } from "vitest";
import { COOKIE, handleMe, type Env, type KV } from "./api";
import type { GoogleUser } from "./google";
import { handleFriends, handleTldr } from "./social";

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
    expect(body.friends).toEqual([{ code: bCode, name: b.name, picture: "", planner: { version: 2 }, updatedAt: "2026-11-30T00:00:00.000Z" }]);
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
  const notes = [{ id: "n1", title: "Gold", body: "Run Serca https://example.com", updatedAt: "" }];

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
