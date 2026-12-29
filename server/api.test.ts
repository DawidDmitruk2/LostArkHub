import { beforeAll, describe, expect, it } from "vitest";
import { COOKIE, OAUTH_COOKIE, handleConfig, handleData, handleDeleteAccount, handleLogin, handleLoginStart, handleLogout, handleMe, type Env, type KV } from "./api";
import { verifyGoogleIdToken, type Jwk } from "./google";

const CLIENT = "test-client.apps.googleusercontent.com";
const ORIGIN = "https://hub.example";
const NOW = 1_800_000_000_000;

let privateKey: CryptoKey;
let jwks: Jwk[];

const b64url = (b: Uint8Array | string) =>
  Buffer.from(typeof b === "string" ? new TextEncoder().encode(b) : b)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

async function sign(payload: Record<string, unknown>, kid = "k1", key = privateKey) {
  const head = b64url(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}

const claims = (over: Record<string, unknown> = {}) => ({
  iss: "https://accounts.google.com",
  aud: CLIENT,
  sub: "1234567890",
  email: "player@example.com",
  name: "Mokoko Fan",
  picture: "https://lh3.googleusercontent.com/a/x",
  exp: NOW / 1000 + 600,
  ...over,
});

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  privateKey = pair.privateKey;
  const pub = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as Jwk;
  jwks = [{ ...pub, kid: "k1" }];
});

const getKeys = async () => jwks;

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

const SID = "a".repeat(64);
const deps = { getKeys, now: () => NOW, newId: () => SID };

function req(path: string, init: RequestInit & { cookie?: string; origin?: string | null } = {}) {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", init.cookie);
  const origin = init.origin === undefined ? ORIGIN : init.origin;
  if (origin) headers.set("origin", origin);
  return new Request(ORIGIN + path, { ...init, headers });
}

describe("verifyGoogleIdToken", () => {
  const verify = (t: string) => verifyGoogleIdToken(t, CLIENT, getKeys, NOW / 1000);

  it("accepts a valid token", async () => {
    await expect(verify(await sign(claims()))).resolves.toMatchObject({ sub: "1234567890", name: "Mokoko Fan" });
  });
  it("rejects wrong audience, issuer, expiry and kid", async () => {
    await expect(verify(await sign(claims({ aud: "other" })))).rejects.toThrow("Wrong audience");
    await expect(verify(await sign(claims({ iss: "evil.com" })))).rejects.toThrow("Wrong issuer");
    await expect(verify(await sign(claims({ exp: NOW / 1000 - 120 })))).rejects.toThrow("Token expired");
    await expect(verify(await sign(claims(), "nope"))).rejects.toThrow("Unknown signing key");
  });
  it("rejects tampered payloads and junk", async () => {
    const [h, , s] = (await sign(claims())).split(".");
    await expect(verify(`${h}.${b64url(JSON.stringify(claims({ sub: "attacker" })))}.${s}`)).rejects.toThrow("Bad signature");
    await expect(verify("not-a-jwt")).rejects.toThrow("Malformed");
  });
});

describe("auth + data API", () => {
  const env = (): Env & { LAH_KV: MemKV } => ({ LAH_KV: new MemKV(), GOOGLE_CLIENT_ID: CLIENT });

  const login = async (e: Env) => {
    const body = JSON.stringify({ credential: await sign(claims()) });
    return handleLogin(req("/api/auth/google", { method: "POST", body, headers: { "content-type": "application/json" } }), e, deps);
  };

  it("reports when sign-in is not configured", async () => {
    expect(await handleConfig({}).json()).toEqual({ enabled: false, googleClientId: null, discord: false });
    expect(await handleConfig(env()).json()).toEqual({ enabled: true, googleClientId: CLIENT, discord: false });
    expect((await handleData(req("/api/data"), {})).status).toBe(503);
  });

  it("logs in, sets an HttpOnly session cookie and reports the user", async () => {
    const e = env();
    const res = await login(e);
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain(`${COOKIE}=${SID}`);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(await res.json()).toEqual({ user: { name: "Mokoko Fan", email: "player@example.com", picture: claims().picture } });

    const me = await handleMe(req("/api/auth/me", { cookie: `${COOKIE}=${SID}` }), e);
    expect((await me.json()).user.name).toBe("Mokoko Fan");
    expect(await (await handleMe(req("/api/auth/me"), e)).json()).toMatchObject({ user: null, config: { enabled: true } });
  });

  it("redirect sign-in: start sends the browser to Google and the callback checks state and nonce", async () => {
    const e = env();
    let n = 0;
    const start = handleLoginStart(req("/api/auth/google/start"), e, { newId: () => `id${++n}` });
    expect(start.status).toBe(302);
    const to = new URL(start.headers.get("location")!);
    expect(to.origin + to.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(to.searchParams.get("client_id")).toBe(CLIENT);
    expect(to.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/callback`);
    expect(to.searchParams.get("response_type")).toBe("id_token");
    expect(to.searchParams.get("state")).toBe("id1");
    expect(to.searchParams.get("nonce")).toBe("id2");
    expect(start.headers.get("set-cookie")).toContain(`${OAUTH_COOKIE}=id1.id2`);

    const post = async (state: string, nonce: string, cookie = `${OAUTH_COOKIE}=id1.id2`) =>
      handleLogin(
        req("/api/auth/google", { method: "POST", body: JSON.stringify({ credential: await sign(claims({ nonce })), state }), cookie }),
        e,
        deps,
      );
    expect((await post("wrong", "id2")).status).toBe(401);
    expect((await post("id1", "other")).status).toBe(401);
    expect((await post("id1", "id2", "")).status).toBe(401);
    const ok = await post("id1", "id2");
    expect(ok.status).toBe(200);
    const cookies = ok.headers.getSetCookie();
    expect(cookies.some((c) => c.startsWith(`${COOKIE}=${SID}`))).toBe(true);
    expect(cookies.some((c) => c.startsWith(`${OAUTH_COOKIE}=;`))).toBe(true);
  });

  it("rejects bad credentials and cross-site logins", async () => {
    const e = env();
    const bad = await handleLogin(req("/api/auth/google", { method: "POST", body: JSON.stringify({ credential: "x.y.z" }) }), e, deps);
    expect(bad.status).toBe(401);
    const body = JSON.stringify({ credential: await sign(claims()) });
    const cross = await handleLogin(req("/api/auth/google", { method: "POST", body, origin: "https://evil.example" }), e, deps);
    expect(cross.status).toBe(403);
    expect(e.LAH_KV.map.size).toBe(0);
  });

  it("saves and loads only the allowed fields per user", async () => {
    const e = env();
    await login(e);
    const cookie = `${COOKIE}=${SID}`;
    expect((await handleData(req("/api/data"), e)).status).toBe(401);

    const empty = await (await handleData(req("/api/data", { cookie }), e)).json();
    expect(empty).toEqual({ data: null, updatedAt: null });

    const put = await handleData(
      req("/api/data", { method: "PUT", cookie, body: JSON.stringify({ data: { planner: { a: 1 }, builds: [], evil: "x" } }) }),
      e,
      deps,
    );
    expect(put.status).toBe(200);
    const got = await (await handleData(req("/api/data", { cookie }), e)).json();
    expect(got).toEqual({ data: { planner: { a: 1 }, builds: [] }, updatedAt: new Date(NOW).toISOString() });
    expect([...e.LAH_KV.map.keys()]).toContain("data:1234567890");
  });

  it("rejects cross-site, oversized and malformed writes", async () => {
    const e = env();
    await login(e);
    const cookie = `${COOKIE}=${SID}`;
    const put = (body: string, origin?: string | null) => handleData(req("/api/data", { method: "PUT", cookie, body, origin }), e);
    expect((await put(JSON.stringify({ data: {} }), "https://evil.example")).status).toBe(403);
    expect((await put(JSON.stringify({ data: { planner: "x".repeat(200_000) } }))).status).toBe(413);
    expect((await put("{nope")).status).toBe(400);
    expect((await put(JSON.stringify({ data: [1] }))).status).toBe(400);
  });

  it("logout deletes the session and clears the cookie", async () => {
    const e = env();
    await login(e);
    const res = await handleLogout(req("/api/auth/logout", { method: "POST", cookie: `${COOKIE}=${SID}` }), e);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(e.LAH_KV.map.has(`session:${SID}`)).toBe(false);
    expect(await (await handleMe(req("/api/auth/me", { cookie: `${COOKIE}=${SID}` }), e)).json()).toMatchObject({ user: null, config: { enabled: true } });
  });

  it("delete account removes data, profile, friend code, friends and every session", async () => {
    const e = env();
    const ids = ["b".repeat(64), "c".repeat(64)];
    let n = 0;
    for (const _ of ids) {
      const body = JSON.stringify({ credential: await sign(claims()) });
      await handleLogin(req("/api/auth/google", { method: "POST", body }), e, { ...deps, newId: () => ids[n++] });
    }
    const sub = claims().sub;
    const other = "9".repeat(64);
    await e.LAH_KV.put(`session:${other}`, JSON.stringify({ user: { ...claims(), sub: "someone-else" }, created: 0 }));
    await e.LAH_KV.put(`data:${sub}`, JSON.stringify({ data: { planner: 1 } }));
    await e.LAH_KV.put(`profile:${sub}`, JSON.stringify({ code: "ABCD2345", name: "", picture: "" }));
    await e.LAH_KV.put("code:ABCD2345", sub);
    await e.LAH_KV.put(`friends:${sub}`, "[]");
    await e.LAH_KV.put("data:someone-else", "{}");

    const del = (init: Parameters<typeof req>[1]) => handleDeleteAccount(req("/api/account", { method: "DELETE", ...init }), e);
    expect((await del({ cookie: `${COOKIE}=${ids[0]}`, origin: "https://evil.example" })).status).toBe(403);
    expect((await del({})).status).toBe(401);
    expect((await handleDeleteAccount(req("/api/account", { cookie: `${COOKIE}=${ids[0]}` }), e)).status).toBe(405);

    const res = await del({ cookie: `${COOKIE}=${ids[0]}` });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    expect([...e.LAH_KV.map.keys()].sort()).toEqual([`session:${other}`, "data:someone-else"].sort());
  });
});
