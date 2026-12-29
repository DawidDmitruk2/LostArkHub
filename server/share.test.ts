import { beforeEach, describe, expect, it } from "vitest";
import { handleDeleteAccount, type KV } from "./api";
import { handleShare } from "./share";

class MemKV implements KV {
  map = new Map<string, string>();
  get = async (k: string) => this.map.get(k) ?? null;
  put = async (k: string, v: string) => void this.map.set(k, v);
  delete = async (k: string) => void this.map.delete(k);
}

const ORIGIN = "https://hub.example";
const OWNER = "a".repeat(64);
const OTHER = "b".repeat(64);
const ADMIN = "c".repeat(64);
const group = (id: string, title = "") => ({
  id,
  raidId: "belgardin",
  mode: 1,
  size: 8,
  title,
  when: "Wed 20:00",
  slots: [{ name: "Aurelith", className: "Deadeye", ilvl: 1772.6, source: "me", roster: "me" }, { name: "Pal", className: "Bard", source: "friend", roster: "friend:SECRETCD", role: "support" }, null],
});

let kv: MemKV;
let env: { LAH_KV: MemKV; GOOGLE_CLIENT_ID: string; ADMIN_EMAILS: string };
let n: number;
const saveGroups = (groups: unknown[]) => kv.put("data:owner", JSON.stringify({ data: { groups, planner: { region: "CE" } }, updatedAt: "2026-12-29T12:00:00.000Z" }));
beforeEach(async () => {
  kv = new MemKV();
  env = { LAH_KV: kv, GOOGLE_CLIENT_ID: "c", ADMIN_EMAILS: "boss@example.com" };
  n = 0;
  for (const [sid, sub, email] of [[OWNER, "owner", "o@example.com"], [OTHER, "other", "x@example.com"], [ADMIN, "admin", "boss@example.com"]])
    await kv.put(`session:${sid}`, JSON.stringify({ user: { sub, email, emailVerified: true, name: "", picture: "" }, created: 0 }));
  await saveGroups([group("g1", "Static"), group("g2")]);
});
const call = (method: string, path = "", sid?: string, body?: unknown, origin = ORIGIN) =>
  handleShare(new Request(`${ORIGIN}/api/share${path}`, { method, headers: { origin, ...(sid ? { cookie: `lah_session=${sid}` } : {}) }, body: body ? JSON.stringify(body) : undefined }), env, {
    newId: () => String(++n).repeat(12),
  });

describe("live links", () => {
  it("show the group as it is now, to anyone, without friend codes", async () => {
    const post = await call("POST", "", OWNER, { group: "g1" });
    expect(post.status).toBe(201);
    const { id } = await post.json();
    const got = await (await call("GET", `/${id}`)).json();
    expect(got).toMatchObject({ region: "CE", updatedAt: "2026-12-29T12:00:00.000Z" });
    expect(got.groups).toHaveLength(1);
    expect(got.groups[0].slots.slice(0, 3)).toEqual([{ name: "Aurelith", className: "Deadeye", ilvl: 1772 }, { name: "Pal", className: "Bard", role: "support" }, null]);
    expect(JSON.stringify(got)).not.toMatch(/SECRETCD|owner/);

    await saveGroups([group("g1", "New name")]);
    expect((await (await call("GET", `/${id}`)).json()).groups[0].title).toBe("New name");
    await saveGroups([group("g2")]);
    expect((await call("GET", `/${id}`)).status).toBe(404);
  });

  it("need an account, and a group that is saved to it", async () => {
    expect((await call("POST", "", undefined, { group: "g1" })).status).toBe(401);
    expect((await call("POST", "", OWNER, { group: "nope" })).status).toBe(400);
    expect((await call("POST", "", OTHER, { group: "g1" })).status).toBe(400);
    expect((await call("POST", "", OWNER, { group: "g1" }, "https://evil.example")).status).toBe(403);
    expect((await call("GET", "/000000000000")).status).toBe(404);
    expect((await call("GET", "/..%2Fdata")).status).toBe(404);
  });

  it("are reused, listed, and one link can show every group", async () => {
    const a = await (await call("POST", "", OWNER, { group: "g1" })).json();
    expect(await (await call("POST", "", OWNER, { group: "g1" })).json()).toEqual(a);
    const all = await (await call("POST", "", OWNER, { group: "all" })).json();
    expect((await (await call("GET", `/${all.id}`)).json()).groups).toHaveLength(2);
    expect(await (await call("GET", "", OWNER)).json()).toEqual({ links: { g1: a.id, all: all.id } });
  });

  it("can be stopped by their owner or the site owner, not by others", async () => {
    const { id } = await (await call("POST", "", OWNER, { group: "g1" })).json();
    expect((await call("DELETE", `/${id}`, OTHER)).status).toBe(403);
    expect((await call("DELETE", `/${id}`)).status).toBe(401);
    expect((await call("DELETE", `/${id}`, OWNER)).status).toBe(200);
    expect((await call("GET", `/${id}`)).status).toBe(404);
    const next = await (await call("POST", "", OWNER, { group: "g1" })).json();
    expect(next.id).not.toBe(id);
    expect((await call("DELETE", `/${next.id}`, ADMIN)).status).toBe(200);
    expect(await (await call("GET", "", OWNER)).json()).toEqual({ links: {} });
  });

  it("go away with the account, and old copied shares no longer open", async () => {
    const { id } = await (await call("POST", "", OWNER, { group: "g1" })).json();
    await handleDeleteAccount(new Request(`${ORIGIN}/api/account`, { method: "DELETE", headers: { origin: ORIGIN, cookie: `lah_session=${OWNER}` } }), env);
    expect([...kv.map.keys()].filter((k) => k.startsWith("share") || k.endsWith(":owner"))).toEqual([]);
    expect((await call("GET", `/${id}`)).status).toBe(404);
    await kv.put("share:0123456789ab", JSON.stringify({ groups: [group("x")], region: "NA", createdAt: "" }));
    expect((await call("GET", "/0123456789ab")).status).toBe(404);
  });
});
