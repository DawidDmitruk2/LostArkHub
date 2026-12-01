import { describe, expect, it } from "vitest";
import type { KV } from "./api";
import { handleShare } from "./share";

class MemKV implements KV {
  map = new Map<string, string>();
  ttl = new Map<string, number | undefined>();
  async get(k: string) {
    return this.map.get(k) ?? null;
  }
  async put(k: string, v: string, o?: { expirationTtl?: number }) {
    this.map.set(k, v);
    this.ttl.set(k, o?.expirationTtl);
  }
  async delete(k: string) {
    this.map.delete(k);
  }
}

const ORIGIN = "https://hub.example";

describe("share links", () => {
  it("stores a cleaned snapshot (no friend codes) and serves it back", async () => {
    const kv = new MemKV();
    const env = { LAH_KV: kv };
    const group = {
      id: "local",
      raidId: "belgardin",
      mode: 1,
      size: 8,
      title: "Static",
      when: "Wed 20:00",
      slots: [
        { name: "Aurelith", className: "Deadeye", ilvl: 1772.6, source: "me", roster: "me" },
        { name: "Pal", className: "Bard", ilvl: 1771, source: "friend", owner: "Pal", roster: "friend:SECRETCD", role: "support" },
        null,
      ],
    };
    const post = await handleShare(
      new Request(`${ORIGIN}/api/share`, { method: "POST", headers: { origin: ORIGIN }, body: JSON.stringify({ groups: [group], region: "NA" }) }),
      env,
      { newId: () => "abcdef1234567890", now: () => 0 },
    );
    expect(post.status).toBe(201);
    expect(await post.json()).toEqual({ id: "abcdef123456" });
    expect(kv.map.get("share:abcdef123456")).not.toContain("SECRETCD");
    expect(kv.ttl.get("share:abcdef123456")).toBe(60 * 60 * 24 * 180);

    const got = await (await handleShare(new Request(`${ORIGIN}/api/share/abcdef123456`), env)).json();
    expect(got.region).toBe("NA");
    expect(got.groups[0].slots.slice(0, 3)).toEqual([
      { name: "Aurelith", className: "Deadeye", ilvl: 1772 },
      { name: "Pal", className: "Bard", ilvl: 1771, role: "support" },
      null,
    ]);
    expect(got.groups[0].slots).toHaveLength(8);
  });

  it("rejects cross-site posts, empty shares and bad ids", async () => {
    const env = { LAH_KV: new MemKV() };
    const body = JSON.stringify({ groups: [{ raidId: "serca", mode: 0, size: 4, slots: [] }] });
    expect((await handleShare(new Request(`${ORIGIN}/api/share`, { method: "POST", headers: { origin: "https://evil.example" }, body }), env)).status).toBe(403);
    expect((await handleShare(new Request(`${ORIGIN}/api/share`, { method: "POST", headers: { origin: ORIGIN }, body: '{"groups":[]}' }), env)).status).toBe(400);
    expect((await handleShare(new Request(`${ORIGIN}/api/share/../../x`), env)).status).toBe(404);
    expect((await handleShare(new Request(`${ORIGIN}/api/share/000000000000`), env)).status).toBe(404);
  });
});

describe("share preview pictures", () => {
  // Smallest valid PNG (1×1).
  const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const body = (image?: string) => JSON.stringify({ groups: [{ raidId: "serca", mode: 0, size: 4, slots: [{ name: "A" }] }], region: "NA", ...(image ? { image } : {}) });
  const post = (env: { LAH_KV: MemKV }, b: string, id: string) =>
    handleShare(new Request(`${ORIGIN}/api/share`, { method: "POST", headers: { origin: ORIGIN }, body: b }), env, { newId: () => id });

  it("stores a PNG with the share and serves it", async () => {
    const env = { LAH_KV: new MemKV() };
    await post(env, body(`data:image/png;base64,${PNG}`), "aaaaaaaaaaaa");
    expect(JSON.parse(env.LAH_KV.map.get("share:aaaaaaaaaaaa")!).image).toBe(true);
    const res = await handleShare(new Request(`${ORIGIN}/api/share/aaaaaaaaaaaa/image.png`), env);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await res.arrayBuffer()).slice(1, 4)).toEqual(new Uint8Array([0x50, 0x4e, 0x47]));
  });

  it("ignores anything that isn't a real PNG, and the share still works", async () => {
    const env = { LAH_KV: new MemKV() };
    const res = await post(env, body(`data:image/png;base64,${btoa("<svg onload=alert(1)>")}`), "bbbbbbbbbbbb");
    expect(res.status).toBe(201);
    expect(JSON.parse(env.LAH_KV.map.get("share:bbbbbbbbbbbb")!).image).toBeUndefined();
    expect(env.LAH_KV.map.has("shareimg:bbbbbbbbbbbb")).toBe(false);
    expect((await handleShare(new Request(`${ORIGIN}/api/share/bbbbbbbbbbbb/image.png`), env)).status).toBe(404);
  });
});
