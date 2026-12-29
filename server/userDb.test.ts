import { describe, expect, it } from "vitest";
import type { KV } from "./api";
import { handleShare } from "./share";
import { sqliteD1 } from "./sqliteD1";
import { cleanUp, DAILY, ipKey, underDailyLimit, userStore } from "./userDb";
import worker, { type WorkerEnv } from "./worker";

class MemKV implements KV {
  map = new Map<string, string>();
  puts = 0;
  get = async (k: string) => this.map.get(k) ?? null;
  put = async (k: string, v: string) => void (this.puts++, this.map.set(k, v));
  delete = async (k: string) => void this.map.delete(k);
}
const DAY = 86_400_000;
const T = Date.parse("2026-12-29T12:00:00Z");
const from = (ip: string) => new Request("https://x/", { headers: { "cf-connecting-ip": ip } });

describe("user data in D1", () => {
  it("keeps user data out of KV and site content in it", async () => {
    const kv = new MemKV();
    const s = userStore(kv, sqliteD1());
    await s.put("data:1", "a");
    await s.put("data:1", "b");
    expect(await s.get("data:1")).toBe("b");
    expect(kv.puts).toBe(0);
    await s.put("tldr", "note");
    await s.put("shareimg:1", "png");
    expect([...kv.map.keys()]).toEqual(["tldr", "shareimg:1"]);
  });

  it("still reads accounts saved in KV, prefers the newer save, and deletes both", async () => {
    const kv = new MemKV();
    kv.map.set("data:1", "old");
    const s = userStore(kv, sqliteD1());
    expect(await s.get("data:1")).toBe("old");
    await s.put("data:1", "new");
    expect(await s.get("data:1")).toBe("new");
    await s.delete("data:1");
    expect(await s.get("data:1")).toBeNull();
    expect(kv.map.size).toBe(0);
  });

  it("expires sessions, and the clean-up removes only what's over", async () => {
    const db = sqliteD1();
    let now = T;
    const s = userStore(new MemKV(), db, () => now);
    await s.put("session:1", "x", { expirationTtl: 60 });
    await s.put("data:1", "keep");
    expect(await s.get("session:1")).toBe("x");
    now += 61_000;
    expect(await s.get("session:1")).toBeNull();
    await cleanUp(db, now);
    expect((await db.prepare("SELECT COUNT(*) AS n FROM store").first<{ n: number }>())?.n).toBe(1);
    expect(await s.get("data:1")).toBe("keep");
  });
});

describe("daily limits", () => {
  it("stop at the limit, per person, and start again the next day", async () => {
    const env = { DB: sqliteD1() };
    for (let i = 0; i < DAILY.share; i++) expect(await underDailyLimit(env, "share", "1.1.1.1", T)).toBe(true);
    expect(await underDailyLimit(env, "share", "1.1.1.1", T)).toBe(false);
    expect(await underDailyLimit(env, "share", "2.2.2.2", T)).toBe(true);
    expect(await underDailyLimit(env, "share", "1.1.1.1", T + DAY)).toBe(true);
    await cleanUp(env.DB, T + DAY);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM usage").first<{ n: number }>())?.n).toBe(1);
  });

  it("count an IPv6 user's whole network as one address", () => {
    expect(ipKey(from("1.2.3.4"))).toBe("1.2.3.4");
    expect(ipKey(from("2001:db8:1:2:aaaa::1"))).toBe("2001:db8:1:2");
    expect(ipKey(from("2001:0db8:1:2:b:c:d:e"))).toBe("2001:db8:1:2");
    expect(ipKey(from("2001:db8::1"))).toBe("2001:db8:0:0");
  });

  it("refuse the 21st share of the day; saves over the limit are refused too", async () => {
    const env = { LAH_KV: new MemKV(), DB: sqliteD1() };
    const share = () =>
      handleShare(
        new Request("https://x/api/share", {
          method: "POST",
          headers: { origin: "https://x", "cf-connecting-ip": "1.1.1.1" },
          body: JSON.stringify({ region: "CE", groups: [{ raidId: "serca", mode: 0, size: 4, title: "t", slots: [{ name: "Abc" }] }] }),
        }),
        env,
      );
    const codes = [];
    for (let i = 0; i <= DAILY.share; i++) codes.push((await share()).status);
    expect(codes.slice(0, -1).every((c) => c === 201)).toBe(true);
    expect(codes.at(-1)).toBe(429);

    const sid = "a".repeat(64);
    const w: WorkerEnv = { ...env, GOOGLE_CLIENT_ID: "c", ASSETS: { fetch: async () => new Response("") } };
    env.LAH_KV.map.set(`session:${sid}`, JSON.stringify({ user: { sub: "7", name: "", email: "", picture: "" }, created: 0 }));
    const save = () => worker.fetch(new Request("https://x/api/data", { method: "PUT", headers: { origin: "https://x", cookie: `lah_session=${sid}` }, body: '{"data":{"notepad":"hi"}}' }), w, { waitUntil: () => {} });
    for (let i = 0; i < DAILY.save; i++) expect((await save()).status).toBe(200);
    expect((await save()).status).toBe(429);
    expect(env.LAH_KV.map.has("data:7")).toBe(false);
  });

  it("answer 503 instead of crashing when the database is over its limit", async () => {
    const DB = { prepare: () => { throw new Error("D1_ERROR: daily limit"); } };
    const env = { LAH_KV: new MemKV(), DB, GOOGLE_CLIENT_ID: "c", ASSETS: { fetch: async () => new Response("") } } as WorkerEnv;
    const res = await worker.fetch(new Request("https://x/api/auth/me", { headers: { cookie: `lah_session=${"a".repeat(64)}` } }), env, { waitUntil: () => {} });
    expect(res.status).toBe(503);
  });
});
