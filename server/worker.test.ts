import { describe, expect, it } from "vitest";
import worker, { limitFor, type RateLimiter, type WorkerEnv } from "./worker";

/** A limiter that allows `max` calls per key. */
function fakeLimiter(max: number): RateLimiter & { keys: string[] } {
  const counts = new Map<string, number>();
  const keys: string[] = [];
  return {
    keys,
    async limit({ key }) {
      keys.push(key);
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      return { success: n <= max };
    },
  };
}

const env = (w: RateLimiter, l: RateLimiter): WorkerEnv => ({ ASSETS: { fetch: async () => new Response("asset") }, WRITE_LIMITER: w, LOOKUP_LIMITER: l });
const ctx = { waitUntil: () => undefined };

describe("rate limiting", () => {
  it("limits writes per session (or IP) and lookups per IP; plain reads are never limited", () => {
    const e = env(fakeLimiter(1), fakeLimiter(1));
    const ip = { "cf-connecting-ip": "1.2.3.4" };
    expect(limitFor(new Request("https://x/api/data", { method: "PUT", headers: { ...ip, cookie: `lah_session=${"a".repeat(64)}` } }), "/api/data", e)?.key).toBe(
      `s:${"a".repeat(16)}`,
    );
    expect(limitFor(new Request("https://x/api/friends", { method: "POST", headers: ip }), "/api/friends", e)?.key).toBe("ip:1.2.3.4");
    expect(limitFor(new Request("https://x/api/logs", { headers: ip }), "/api/logs", e)?.limiter).toBe(e.LOOKUP_LIMITER);
    expect(limitFor(new Request("https://x/api/tldr"), "/api/tldr", e)).toBeNull();
  });

  it("answers 429 once the limit is used up", async () => {
    const e = env(fakeLimiter(1), fakeLimiter(1));
    const put = () => new Request("https://x/api/auth/logout", { method: "POST", headers: { "cf-connecting-ip": "9.9.9.9", origin: "https://x" } });
    expect((await worker.fetch(put(), e, ctx)).status).not.toBe(429);
    const blocked = await worker.fetch(put(), e, ctx);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
  });

  it("does nothing when the limiter bindings are missing", async () => {
    const e: WorkerEnv = { ASSETS: { fetch: async () => new Response("asset") } };
    for (let i = 0; i < 5; i++) expect((await worker.fetch(new Request("https://x/api/auth/logout", { method: "POST" }), e, ctx)).status).not.toBe(429);
  });
});
