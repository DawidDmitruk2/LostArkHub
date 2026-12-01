import { describe, expect, it } from "vitest";
import { getSession, isAdmin, type KV } from "./api";
import { handleDiscordCallback, handleDiscordStart } from "./discord";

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

const ORIGIN = "https://hub.example";
const env = () => ({ LAH_KV: new MemKV(), DISCORD_CLIENT_ID: "123", DISCORD_CLIENT_SECRET: "shh", ADMIN_EMAILS: "me@example.com" });
const sid = "a".repeat(64);

describe("Discord sign-in", () => {
  it("start redirects to Discord with a state that is also set as a cookie", () => {
    const res = handleDiscordStart(new Request(`${ORIGIN}/api/auth/discord/start`), env(), { newId: () => "st4te" });
    const loc = new URL(res.headers.get("location")!);
    expect(loc.origin + loc.pathname).toBe("https://discord.com/oauth2/authorize");
    expect(loc.searchParams.get("state")).toBe("st4te");
    expect(loc.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/auth/discord/callback`);
    expect(res.headers.get("set-cookie")).toMatch(/^lah_dstate=st4te;.*HttpOnly/);
  });

  it("rejects a callback whose state doesn't match the cookie", async () => {
    const e = env();
    const res = await handleDiscordCallback(new Request(`${ORIGIN}/api/auth/discord/callback?code=c&state=evil`, { headers: { cookie: "lah_dstate=good" } }), e);
    expect(res.headers.get("location")).toContain("error=");
    expect(e.LAH_KV.map.size).toBe(0);
  });

  it("swaps the code server-side, starts a session and never grants owner rights", async () => {
    const e = env();
    const calls: string[] = [];
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url.endsWith("/oauth2/token")) {
        expect(String(init?.body)).toContain("client_secret=shh");
        return new Response(JSON.stringify({ access_token: "tok" }));
      }
      return new Response(JSON.stringify({ id: "42", username: "bozy", global_name: "Bozy", avatar: "abc", email: "me@example.com", verified: true }));
    }) as typeof fetch;
    const res = await handleDiscordCallback(
      new Request(`${ORIGIN}/api/auth/discord/callback?code=c&state=s1`, { headers: { cookie: "lah_dstate=s1" } }),
      e,
      { fetch: fakeFetch, newId: () => sid, now: () => 0 },
    );
    expect(calls).toHaveLength(2);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`${ORIGIN}/auth/callback#provider=discord`);
    expect(res.headers.get("set-cookie")).toContain(`lah_session=${sid}`);
    const s = await getSession(new Request(ORIGIN, { headers: { cookie: `lah_session=${sid}` } }), e);
    expect(s?.session.user).toMatchObject({ sub: "discord:42", name: "Bozy", picture: "https://cdn.discordapp.com/avatars/42/abc.png?size=128" });
    expect(isAdmin(e, s?.session.user)).toBe(false);
  });
});
