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
