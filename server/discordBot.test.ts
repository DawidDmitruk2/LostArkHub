import { existsSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CLASSES } from "../src/data/classes";
import { emojiName } from "../src/lib/rosterText";
import { handleData, handleDeleteAccount, type KV } from "./api";
import { handleDiscordLink, handleInteraction, phoneEmbeds, rosterEmbed, rosterMessage, setupBot, updatePosts } from "./discordBot";

class MemKV implements KV {
  map = new Map<string, string>();
  get = async (k: string) => this.map.get(k) ?? null;
  put = async (k: string, v: string) => void this.map.set(k, v);
  delete = async (k: string) => void this.map.delete(k);
}

const ORIGIN = "https://hub.example";
const SID = "a".repeat(64);
const planner = (ilvl: number) => ({ version: 2, characters: [{ id: "1", name: "Lights", className: "Breaker", ilvl, raids: [], extras: [] }], done: {}, periods: { daily: 0, weekly: 0 }, region: "CE" });
const hex = (b: ArrayBuffer) => Buffer.from(b).toString("hex");

let keys: CryptoKeyPair;
let publicKey: string;
beforeAll(async () => {
  keys = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  publicKey = hex(await crypto.subtle.exportKey("raw", keys.publicKey));
});

let kv: MemKV;
let env: { LAH_KV: MemKV; GOOGLE_CLIENT_ID: string; DISCORD_CLIENT_ID: string; DISCORD_BOT_TOKEN: string; DISCORD_PUBLIC_KEY: string; ASSETS: { fetch(r: Request): Promise<Response> } };
let calls: { method: string; path: string; body: any }[];
let answer: (method: string, path: string) => Response;
let jobs: Promise<unknown>[];
const ctx = { waitUntil: (p: Promise<unknown>) => void jobs.push(p) };
const deps = {
  fetch: (async (url: string, init: RequestInit) => {
    const path = url.replace("https://discord.com/api/v10", "");
    calls.push({ method: init.method!, path, body: init.body ? JSON.parse(init.body as string) : undefined });
    return answer(init.method!, path);
  }) as unknown as typeof fetch,
};
/** A posted card as text: the rows of its tables put back together. */
const shown = (body: any): string => {
  const [e] = body.embeds ?? [];
  if (!e) return body.content;
  const out = [e.description];
  for (let i = 0; i < e.fields.length; i++) {
    if (!e.fields[i].inline) out.push(e.fields[i].name, e.fields[i].value);
    else {
      const [a, b, c] = e.fields.slice(i, i + 3).map((f: any) => f.value.split("\n"));
      out.push(e.fields[i].name, ...a.map((_: string, n: number) => `${a[n]}|${b[n]}|${c[n]}`.replaceAll("<:cpnone:9>", "")));
      i += 2;
    }
  }
  return out.filter(Boolean).join("\n");
};
const ok = (b: unknown = {}) => new Response(JSON.stringify(b));

beforeEach(async () => {
  kv = new MemKV();
  env = { LAH_KV: kv, GOOGLE_CLIENT_ID: "g", DISCORD_CLIENT_ID: "77", DISCORD_BOT_TOKEN: "t", DISCORD_PUBLIC_KEY: publicKey, ASSETS: { fetch: async () => new Response("png", { headers: { "content-type": "image/png" } }) } };
  calls = [];
  jobs = [];
  (deps as any).lookup = async () => new Response("", { status: 502 }); // No lostark.bible: /sync uses the planner.
  let n = 0;
  answer = (m, path) => {
    if (path.endsWith("/webhooks")) return m === "GET" ? ok([{ id: "1", application_id: "other", token: "x" }]) : ok({ id: "h", token: "ht" });
    return m === "POST" ? ok({ id: `msg${++n}`, ...calls.at(-1)!.body }) : ok();
  };
  await kv.put("bot:setup", JSON.stringify({ commands: 7, emojis: Object.fromEntries([...CLASSES.map((c) => c.name), "cpdps", "cpsupport", "cpnone"].map((n) => [n, "9"])) }));
  await kv.put("data:discord:5", JSON.stringify({ data: { planner: planner(1770), notepad: "keep" }, updatedAt: "" }));
});

async function send(i: Record<string, unknown>, tamper = "") {
  const body = JSON.stringify({ token: "tok", channel_id: "c1", guild_id: "g", app_permissions: "536890368", member: { user: { id: "5", username: "dawid", global_name: "Dawid", avatar: "av" } }, ...i });
  const signature = hex(await crypto.subtle.sign({ name: "Ed25519" }, keys.privateKey, new TextEncoder().encode("123" + body)));
  const res = await handleInteraction(new Request(`${ORIGIN}/api/discord/interactions`, { method: "POST", headers: { "x-signature-ed25519": signature, "x-signature-timestamp": "123" }, body: body + tamper }), env, ctx, deps);
  await Promise.all(jobs);
  return { status: res.status, ...(await res.json()) } as any;
}
const save = (text: string, extra = {}) => send({ type: 5, data: { custom_id: "save", components: [{ type: 18, component: { type: 4, custom_id: "text", value: text } }] }, ...extra });
const stored = async (key: string) => JSON.parse((await kv.get(key)) ?? "null");

describe("requests from Discord", () => {
  it("need a valid signature", async () => {
    expect(await send({ type: 1 })).toEqual({ status: 200, type: 1 });
    expect((await send({ type: 1 }, " ")).status).toBe(401);
    expect((await handleInteraction(new Request(ORIGIN, { method: "POST", body: "{}" }), env, ctx, deps)).status).toBe(401);
  });

  const made = () => calls.filter((c) => c.method === "POST" && (c.body.content || c.body.embeds));

  it("/roster posts the roster under the user's name, with icons; only the private answer has Edit", async () => {
    expect(await send({ type: 2, data: { name: "roster" } })).toMatchObject({ type: 5, data: { flags: 64 } });
    const [post] = made();
    expect(post.path).toBe("/webhooks/h/ht?wait=true&with_components=true");
    expect(post.body).toMatchObject({ username: "Dawid", avatar_url: "https://cdn.discordapp.com/avatars/5/av.png?size=128", allowed_mentions: { parse: [] }, components: [] });
    expect(shown(post.body)).toContain("MAIN\n<:breaker:9> Lights|1770|");
    expect(post.body.embeds[0].description).toBe("My roster");
    expect(post.body.flags).toBeUndefined();
    expect(await stored("rosterposts:discord:5")).toEqual([{ channel: "c1", message: "msg1", sent: JSON.stringify(post.body.embeds), hook: "h/ht", card: true }]);
    expect(calls.at(-1)).toMatchObject({ method: "PATCH", path: "/webhooks/77/tok/messages/@original", body: { components: [{ components: [{ label: "Edit", custom_id: "edit:5" }] }] } });
  });

  it("/roster again updates the message where it is, unless asked to post it again", async () => {
    await send({ type: 2, data: { name: "roster" } });
    calls = [];
    await send({ type: 2, data: { name: "roster" } });
    expect(made()).toEqual([]);
    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/webhooks/h/ht/messages/msg1?with_components=true" });
    expect(calls[1].body.components[0].components[1].url).toBe("https://discord.com/channels/g/c1/msg1");
    expect((await send({ type: 3, data: { custom_id: "again" } })).type).toBe(6);
    expect(calls.map((c) => `${c.method} ${c.path}`)).toContain("DELETE /webhooks/h/ht/messages/msg1?with_components=true");
    expect((await stored("rosterposts:discord:5")).map((p: any) => p.message)).toEqual(["msg2"]);
  });

  it("posts a new one when the old message was deleted", async () => {
    await send({ type: 2, data: { name: "roster" } });
    const before = answer;
    answer = (m, path) => (m === "PATCH" && path.includes("msg1") ? new Response("", { status: 404 }) : before(m, path));
    await send({ type: 2, data: { name: "roster" } });
    expect((await stored("rosterposts:discord:5")).map((p: any) => p.message)).toEqual(["msg2"]);
  });

  it("posts as the bot without Manage Webhooks, and replaces that once it's allowed", async () => {
    await send({ type: 2, data: { name: "roster" }, app_permissions: "3072" });
    expect(made()[0].body).toMatchObject({ flags: 4, content: expect.stringContaining("Lights") }); // No Embed Links: plain text.
    expect(made().map((c) => c.path)).toEqual(["/channels/c1/messages"]);
    expect(calls.at(-1)!.body.components[0].components[1].url).toContain("permissions=536890368");
    calls = [];
    await send({ type: 2, data: { name: "roster" } });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toContain("DELETE /channels/c1/messages/msg1");
    expect((await stored("rosterposts:discord:5"))[0]).toMatchObject({ message: "msg2", hook: "h/ht" });
  });

  it("posts as the bot when the webhook loses the class icons", async () => {
    const before = answer;
    answer = (m, path) => (path.startsWith("/webhooks/h/ht?") ? ok({ id: "bad", content: ":breaker: Lights" }) : before(m, path));
    await send({ type: 2, data: { name: "roster" } });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toContain("DELETE /webhooks/h/ht/messages/bad?with_components=true");
    expect((await stored("rosterposts:discord:5"))[0].hook).toBeUndefined();
  });

  it("uses the channel's webhook in threads", async () => {
    await send({ type: 2, data: { name: "roster" }, channel_id: "t1", channel: { type: 11, parent_id: "c1" } });
    expect(calls[0].path).toBe("/channels/c1/webhooks");
    expect(made()[0].path).toContain("&thread_id=t1");
    await updatePosts(env, "discord:5", { planner: planner(1780) }, deps);
    expect(calls.at(-1)!.path).toBe("/webhooks/h/ht/messages/msg1?with_components=true&thread_id=t1");
  });

  it("replaces a plain message from an older version with the table", async () => {
    await kv.put("rosterposts:discord:5", JSON.stringify([{ channel: "c1", message: "old", sent: "", hook: "h/ht" }]));
    await updatePosts(env, "discord:5", { planner: planner(1780) }, deps);
    expect(calls.at(-1)!.body).toMatchObject({ flags: 4, content: expect.stringContaining("Lights") });
    await send({ type: 2, data: { name: "roster" } });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toContain("DELETE /webhooks/h/ht/messages/old?with_components=true");
    expect(await stored("rosterposts:discord:5")).toMatchObject([{ message: "msg1", card: true }]);
  });

  it("doesn't post where it couldn't update the message", async () => {
    expect((await send({ type: 2, data: { name: "roster" }, app_permissions: "0" })).data).toMatchObject({ flags: 64 });
  });

  it("Edit opens the text for its owner only; saving changes the text and every posted roster", async () => {
    await send({ type: 2, data: { name: "roster" } });
    await send({ type: 2, data: { name: "roster" }, channel_id: "c2" });
    expect((await send({ type: 3, data: { custom_id: "edit:6" } })).data.flags).toBe(64);
    const list = await send({ type: 3, data: { custom_id: "edit:5" } });
    expect(list).toMatchObject({ type: 4, data: { flags: 64 | 32768, components: [{ type: 10 }, { components: [{ label: "Lights", emoji: { id: "9" } }] }, { components: [{ custom_id: "new" }, { custom_id: "section" }, { custom_id: "text" }, { custom_id: "fresh" }] }] } });
    const modal = await send({ type: 3, data: { custom_id: "text" } });
    expect(modal.type).toBe(9);
    expect(modal.data.components[0].component.value).toContain("Lights - 1770");

    calls = [];
    const res = await save("Dawid\n:bard: Pal - 1700 @everyone", { message: { id: "msg1", channel_id: "c1" } });
    expect(res).toMatchObject({ type: 4, data: { content: "Saved.", flags: 64 } });
    expect(calls.at(-1)!.body.allowed_mentions).toEqual({ parse: [] });
    expect(shown(calls.at(-1)!.body)).toBe("Dawid\nCharacter\n<:bard:9> Pal @everyone|1700|");
    expect(calls.filter((c) => c.method === "PATCH").map((c) => c.path)).toEqual(["/webhooks/h/ht/messages/msg1?with_components=true", "/webhooks/h/ht/messages/msg2?with_components=true"]);
    const { data } = await stored("data:discord:5");
    expect(data).toMatchObject({ notepad: "keep", rosterCard: { text: "Dawid\n:bard: Pal - 1700 @everyone" } });
    expect((await save("x")).data.content).toBe("Saved.");
    expect(await save("y", { message: { id: "answer", flags: 64 } })).toMatchObject({ type: 7, data: { content: "Saved." } });
    const menu = (target_id: string) => send({ type: 2, data: { name: "Edit roster", target_id } });
    expect(await menu("msg2")).toMatchObject({ type: 4, data: { flags: 64 | 32768 } });
    expect((await menu("msg9")).data.flags).toBe(64);
  });

  const guest = { member: { user: { id: "8", username: "new", global_name: "New" } } };

  it("lets someone without an account write their own text, edit it and remove it", async () => {
    const box = await send({ type: 2, data: { name: "roster" }, ...guest });
    expect(box).toMatchObject({ type: 9, data: { custom_id: expect.stringMatching(/^post:\w+$/), title: "Write your roster" } });
    expect(box.data.components[0].component.value).toContain(":bard: Character - 1750");
    expect(box.data.components[0].description.length).toBeLessThanOrEqual(100);
    const submit = (custom_id: string, value: string, extra = {}) => send({ type: 5, data: { custom_id, components: [{ component: { value } }] }, ...guest, ...extra });
    expect((await submit("post", " ")).data.content).toContain("empty");
    expect(await submit("post", ":bard: Pal - 1700")).toMatchObject({ type: 5, data: { flags: 64 } });
    expect(made()[0].body.username).toBe("New");
    expect(shown(made()[0].body)).toBe("Character\n<:bard:9> Pal|1700|");
    expect((await send({ type: 3, data: { custom_id: "text" }, ...guest })).data).toMatchObject({ custom_id: expect.stringMatching(/^save:/), components: [{ component: { value: ":bard: Pal - 1700" } }] });
    expect(await submit("save", ":bard: Pal - 1710", { message: { id: "msg1" } })).toMatchObject({ type: 4, data: { content: "Saved." } });
    expect(shown(calls.at(-1)!.body)).toBe("Character\n<:bard:9> Pal|1710|");
    calls = [];
    expect((await submit("save", "", { message: { id: "msg1" } })).type).toBe(6);
    expect(calls.map((c) => c.method)).toEqual(["DELETE"]);
    expect([...kv.map.keys()].filter((k) => k.includes("guest"))).toEqual([]);
  });

  it("a guest can connect any account after confirming; it takes over their text and posts", async () => {
    await send({ type: 5, data: { custom_id: "post", components: [{ component: { value: "Mine\nLights - 1600" } }] }, ...guest });
    const url = new URL(calls.at(-1)!.body.components[0].components[1].url);
    const code = url.searchParams.get("discord")!;
    await kv.put(`session:${SID}`, JSON.stringify({ user: { sub: "goog", email: "", name: "", picture: "" }, created: 0 }));
    await kv.put("data:goog", JSON.stringify({ data: { planner: planner(1700) }, updatedAt: "" }));
    const link = (method: string, c = code, headers: Record<string, string> = { cookie: `lah_session=${SID}`, origin: ORIGIN }) =>
      handleDiscordLink(new Request(`${ORIGIN}/api/discord/link${method === "GET" ? `?code=${c}` : ""}`, { method, headers, body: method === "GET" ? undefined : JSON.stringify({ code: c }) }), env);
    expect((await link("GET", code, {})).status).toBe(401);
    expect((await link("POST", code, { cookie: `lah_session=${SID}`, origin: "https://evil.example" })).status).toBe(403);
    expect(await (await link("GET")).json()).toEqual({ name: "New", linked: false });
    expect((await link("POST")).status).toBe(200);
    expect((await link("POST")).status).toBe(404); // Works once.
    const posted = await send({ type: 2, data: { name: "roster" }, member: { user: { id: "8", username: "new" } } });
    expect(posted.type).toBe(5);
    const patch = calls.find((c) => c.method === "PATCH" && c.path.startsWith("/webhooks/h/"))!;
    expect(patch.path).toBe("/webhooks/h/ht/messages/msg1?with_components=true");
    expect(shown(patch.body)).toBe("Mine\nCharacter\n<:breaker:9> Lights|1600|");
    expect(await stored("rosterposts:goog")).toHaveLength(1);
    expect([...kv.map.keys()].filter((k) => k.includes("guest"))).toEqual([]);

    // Deleting the account forgets the connection and the posts.
    await handleDeleteAccount(new Request(ORIGIN, { method: "DELETE", headers: { cookie: `lah_session=${SID}`, origin: ORIGIN } }), { ...env, DISCORD_BOT_TOKEN: "" } as never);
    expect([...kv.map.keys()].filter((k) => /goog|dlink|dcode/.test(k))).toEqual([]);
  });
});

describe("/addcharacter and /sync", () => {
  it("suggests classes while typing", async () => {
    const res = await send({ type: 4, data: { name: "addcharacter", options: [{ name: "class", value: "bre", focused: true }] } });
    expect(res).toMatchObject({ type: 8, data: { choices: [{ name: "Breaker", value: "Breaker" }] } });
    expect((await send({ type: 4, data: { name: "addcharacter", options: [{ name: "class", value: "", focused: true }] } })).data.choices).toHaveLength(25);
  });

  it("asks for the class, then name, item level and section, and adds the line", async () => {
    await save("-----MAIN-----\nLights - 1770\n\n-----Bench-----\n:bard: Pal - 1700");
    await send({ type: 2, data: { name: "roster" } });
    const grid = await send({ type: 2, data: { name: "addcharacter" } });
    expect(grid.data.flags).toBe(64 | 32768);
    expect(grid.data.content).toBeUndefined();
    const [, ...rows] = grid.data.components;
    const buttons = rows.flatMap((r: any) => r.components);
    expect(buttons.map((b: any) => b.emoji)).toEqual(CLASSES.map((c) => ({ id: "9", name: emojiName(c.name) })));
    expect(new Set(buttons.map((b: any) => b.custom_id)).size).toBe(CLASSES.length);
    expect(Math.max(...rows.map((r: any) => r.components.length))).toBe(5);
    expect(1 + rows.length + buttons.length).toBeLessThanOrEqual(40); // Discord's limit for one message.
    const box = await send({ type: 3, data: { custom_id: "add:Guardian Knight" }, message: { id: "m", flags: 64 } });
    expect(box).toMatchObject({ type: 9, data: { custom_id: "add:Guardian Knight" } });
    expect(box.data.components[3].component.options.map((o: any) => o.label)).toEqual(["MAIN", "Bench"]);
    expect((await send({ type: 2, data: { name: "addcharacter", options: [{ name: "class", value: "Breaker" }] } })).data.custom_id).toBe("add:Breaker");

    const submit = (name: string, ilvl: string, section?: string) =>
      send({ type: 5, data: { custom_id: "add:Guardian Knight", components: [{ component: { custom_id: "name", value: name } }, { component: { custom_id: "ilvl", value: ilvl } }, { component: { custom_id: "section", values: section ? [section] : undefined } }] }, message: { id: "m", flags: 64 } });
    expect((await submit("Bad", "17x0")).data.content).toContain("isn't an item level");
    expect((await submit("Badragon", "1770", "0")).data).toMatchObject({ flags: 32768, components: [{ type: 10, content: "Saved **Badragon**." }] });
    await submit("Late", "1650,5");
    for (const level of ["0", "12345", "-5"]) expect((await submit("Bad", level)).data.content).toContain("isn't an item level");
    for (const level of ["7", "45", "302"]) {
      await submit("Tiny", level);
      expect((await stored("data:discord:5")).data.rosterCard.text).toContain(`:guardianknight: Tiny - ${level}`);
    }
    await save((await stored("data:discord:5")).data.rosterCard.text.replace("\n:guardianknight: Tiny - 302", ""));
    await submit("badragon", "1775");
    await submit("badragon", "");
    await submit("NoLevel", "");
    expect((await stored("data:discord:5")).data.rosterCard.text).toMatch(/:guardianknight: NoLevel$/);
    await save((await stored("data:discord:5")).data.rosterCard.text.replace("\n:guardianknight: NoLevel", ""));
    expect((await stored("data:discord:5")).data.rosterCard.text).toBe("-----MAIN-----\nLights - 1770\n:guardianknight: badragon - 1775\n\n-----Bench-----\n:bard: Pal - 1700\n:guardianknight: Late - 1650");
    expect(shown(calls.at(-1)!.body)).toContain("<:guardianknight:9> badragon|1775|");
  });

  it("/editroster edits a character in a form", async () => {
    await save("-----MAIN-----\nLights - 1770 (main)\n-----Bench-----\n:bard: Pal - 1700");
    await send({ type: 2, data: { name: "roster" } });
    const list = await send({ type: 2, data: { name: "editroster" } });
    const ids = list.data.components[1].components.map((b: any) => b.custom_id);
    expect(ids).toEqual(["char:1:Lights", "char:3:Pal"]);
    const message = { id: "m", flags: 64 | 32768 };
    const box = await send({ type: 3, data: { custom_id: ids[1] }, message });
    expect(box).toMatchObject({ type: 9, data: { custom_id: expect.stringMatching(/^char:3\.\w+:Pal$/), title: "Edit character: Bard" } });
    const parts = box.data.components;
    expect(parts.map((p: any) => p.label)).toEqual(["Name", "Item level (optional)", "Combat power (optional)", "Role", "Move or delete"]);
    expect(parts[0].component.value).toBe("Pal");
    expect(parts[4].component.options.map((o: any) => o.label)).toEqual(["Keep it in Bench", "Move to MAIN", "Delete character"]);
    expect((await send({ type: 3, data: { custom_id: ids[0] }, message })).data.components).toHaveLength(4); // No role for a Breaker.

    const submit = (id: string, f: Record<string, string>) =>
      send({ type: 5, message, data: { custom_id: id, components: Object.entries(f).map(([custom_id, v]) => ({ component: ["role", "section"].includes(custom_id) ? { custom_id, values: [v] } : { custom_id, value: v } })) } });
    const text = async () => (await stored("data:discord:5")).data.rosterCard.text;
    expect((await submit(ids[1], { name: "Pal", ilvl: "", power: "4k" })).data.content).toContain("isn't a combat power");
    const done = await submit(box.data.custom_id, { name: "Pal", ilvl: "1710", power: "7", role: "support", section: "keep" });
    expect(done).toMatchObject({ type: 7, data: { flags: 64 | 32768 } });
    expect(done.data.components[0].content).toContain("Saved **Pal**.");
    expect(shown(calls.at(-1)!.body)).toContain("<:bard:9> Pal|1710|<:cpsupport:9>7");
    await submit(ids[0], { name: "Lights", ilvl: "1775", power: "4,512.3", section: "1" });
    expect(await text()).toBe("-----MAIN-----\n-----Bench-----\n:bard: Pal - 1710 :support: 7\nLights - 1775 :dps: 4512.3 (main)");
    // The list is older than the text: found by name.
    expect((await submit(ids[1], { name: "Pal", section: "remove" })).data.components[0].content).toContain("Deleted **Pal**.");
    expect(await text()).not.toContain("Pal");
    expect((await submit(ids[1], { name: "Pal" })).data.content).toContain("isn't in your roster");
    await save(":bard: Pal2");
    expect((await submit(ids[1], { name: "Pal" })).data.content).toContain("isn't in your roster");
    expect((await save("x", { message })).data.components[0].content).toContain("Saved.");
    expect((await send({ type: 3, data: { custom_id: "new" }, message })).data.components).toHaveLength(8);
  });

  it("can add a section and move someone there", async () => {
    await save("-----MAIN-----\nLights - 1770\n:bard: Pal - 1700");
    await send({ type: 2, data: { name: "roster" } });
    const message = { id: "m", flags: 64 | 32768 };
    const box = await send({ type: 3, data: { custom_id: "section" }, message });
    expect(box).toMatchObject({ type: 9, data: { components: [{ label: "Name" }, { label: "Place" }] } });
    const submit = (title: string) => send({ type: 5, data: { custom_id: "section", components: [{ component: { custom_id: "title", value: title } }, { component: { custom_id: "place", values: ["last"] } }] }, message });
    expect((await submit(" -- ")).data.content).toContain("name");
    expect((await submit("-Bench-")).data.components[0].content).toContain("Added the section **Bench**");
    const form = await send({ type: 3, data: { custom_id: "char:2:Pal" }, message });
    const move = form.data.components.at(-1).component.options.find((o: any) => o.label === "Move to Bench");
    await send({ type: 5, data: { custom_id: form.data.custom_id, components: [{ component: { custom_id: "name", value: "Pal" } }, { component: { custom_id: "ilvl", value: "1700" } }, { component: { custom_id: "section", values: [move.value] } }] }, message });
    expect((await stored("data:discord:5")).data.rosterCard.text).toBe("-----MAIN-----\nLights - 1770\n\n-----Bench-----\n:bard: Pal - 1700");
    expect(shown(calls.at(-1)!.body)).toBe("MAIN\n<:breaker:9> Lights|1770|\nBench\n<:bard:9> Pal|1700|");
  });

  it("can start over with the site's template, after asking", async () => {
    await save("mine\n:bard: Pal");
    await send({ type: 2, data: { name: "roster" } });
    const press = (custom_id: string) => send({ type: 3, data: { custom_id }, message: { id: "m", flags: 64 | 32768 } });
    expect((await press("fresh")).data.components[1].components.map((b: any) => b.custom_id)).toEqual(["fresh!", "list"]);
    expect((await press("list")).data.components[0].content).toContain("Pick a character");
    expect((await stored("data:discord:5")).data.rosterCard.text).toBe("mine\n:bard: Pal");
    expect((await press("fresh!")).data.components[0].content).toContain("Started over.");
    expect((await stored("data:discord:5")).data.rosterCard.text).toBe("My roster\n\n-----MAIN-----\nLights - 1770");
    expect(shown(calls.at(-1)!.body)).toBe("My roster\nMAIN\n<:breaker:9> Lights|1770|");
  });

  it("the character list fits in one message", async () => {
    await save(Array.from({ length: 40 }, (_, n) => `:bard: Pal${n}`).join("\n"));
    const { components } = (await send({ type: 2, data: { name: "editroster" } })).data;
    expect(components.length + components.flatMap((c: any) => c.components ?? []).length).toBeLessThanOrEqual(40);
    expect(components[0].content).toContain("Edit as text");
  });

  it("/sync adds combat power", async () => {
    (deps as any).lookup = async () => ok({ region: "CE", name: "Lights", members: [{ name: "Lights", className: "Breaker", ilvl: 1770, combatPower: { score: 4500.5 } }] });
    await save("Lights - 1770\nPal - 1600");
    await send({ type: 2, data: { name: "sync" } });
    expect(calls.at(-1)!.body.content).toBe("Updated:\nLights: combat power ? → 4500");
    expect((await stored("data:discord:5")).data.rosterCard.text).toBe("Lights - 1770 :dps: 4500\nPal - 1600");
  });

  it("/sync says it needs an account", async () => {
    const res = await send({ type: 2, data: { name: "sync" }, member: { user: { id: "8", username: "new" } } });
    expect(res.data.content).toContain("needs a Lost Ark Hub account");
    expect(res.data.components[0].components[0].url).toContain("/planner?discord=");
  });

  it("/sync updates the planner and the posted roster", async () => {
    await send({ type: 2, data: { name: "roster" } });
    const looks: string[] = [];
    (deps as any).lookup = async (path: string) => (looks.push(path), ok({ region: "CE", name: "Lights", members: [{ name: "Lights", className: "Breaker", ilvl: 1782.5 }] }));
    expect(await send({ type: 2, data: { name: "sync" } })).toMatchObject({ type: 5, data: { flags: 64 } });
    expect(looks).toEqual(["/api/roster?region=CE&name=Lights"]);
    expect(calls.at(-1)!.body.content).toBe("Updated:\nLights: 1770 → 1782");
    expect(shown(calls.at(-2)!.body)).toContain("Lights|1782|");
    expect((await stored("data:discord:5")).data).toMatchObject({ notepad: "keep", planner: { characters: [{ ilvl: 1782 }] } });
    await send({ type: 2, data: { name: "sync" } });
    expect(calls.at(-1)!.body.content).toBe("Everything is up to date.");
    await save("Lights\nPal - 1600");
    await send({ type: 2, data: { name: "sync" } });
    expect(calls.at(-1)!.body.content).toBe("Updated the numbers in your roster.");
    expect(shown(calls.at(-2)!.body)).toBe("Character\n<:breaker:9> Lights|1782|\n\u200b\nPal - 1600");
    expect((await stored("data:discord:5")).data.rosterCard.text).toBe("Lights - 1782\nPal - 1600");
    (deps as any).lookup = async () => new Response("", { status: 502 });
    await send({ type: 2, data: { name: "sync" } });
    expect(calls.at(-1)!.body.content).toContain("numbers from your planner");
  });
});

describe("one roster for every server", () => {
  const put = async (data: unknown) => {
    await kv.put(`session:${SID}`, JSON.stringify({ user: { sub: "discord:5", email: "", name: "", picture: "" }, created: 0 }));
    return (await (await handleData(new Request(`${ORIGIN}/api/data`, { method: "PUT", headers: { cookie: `lah_session=${SID}`, origin: ORIGIN }, body: JSON.stringify({ data }) }), env)).json()).data;
  };

  it("posts and edits the same text in another server, and changes both messages", async () => {
    await send({ type: 2, data: { name: "roster" } });
    await save("Mine\n:bard: Pal - 1700");
    const other = { guild_id: "g2", channel_id: "c9" };
    await send({ type: 2, data: { name: "roster" }, ...other });
    expect((await send({ type: 3, data: { custom_id: "text" }, ...other })).data.components[0].component.value).toBe("Mine\n:bard: Pal - 1700");
    calls = [];
    await save("Mine\n:bard: Pal - 1710", other);
    const patched = calls.filter((c) => c.method === "PATCH");
    expect(patched).toHaveLength(2);
    for (const c of patched) expect(shown(c.body)).toContain("Pal|1710|");
  });

  it("isn't lost when a tab that doesn't know the text saves something else", async () => {
    await save("Mine");
    expect(await put({ planner: planner(1800) })).toMatchObject({ rosterCard: { text: "Mine" }, planner: { characters: [{ ilvl: 1800 }] } });
    expect((await stored("data:discord:5")).data.rosterCard.text).toBe("Mine");
  });

  it("/roster saves the first version it posts", async () => {
    await send({ type: 2, data: { name: "roster" } });
    expect((await stored("data:discord:5")).data).toMatchObject({ notepad: "keep", rosterCard: { text: "My roster\n\n-----MAIN-----\nLights - 1770" } });
  });
});

describe("changes on the site", () => {
  it("aren't sent to Discord, and only /sync changes the numbers", async () => {
    await kv.put(`session:${SID}`, JSON.stringify({ user: { sub: "discord:5", email: "", name: "", picture: "" }, created: 0 }));
    await save("Lights - 1770\n:bard: Pal - 1600");
    await send({ type: 2, data: { name: "roster" } });
    calls = [];
    const rosterCard = { text: "New title\nLights - 1770\n:bard: Pal - 1600", editedAt: Date.now() + 1 };
    await handleData(new Request(`${ORIGIN}/api/data`, { method: "PUT", headers: { cookie: `lah_session=${SID}`, origin: ORIGIN }, body: JSON.stringify({ data: { planner: planner(1800), rosterCard } }) }), env);
    expect(calls).toEqual([]);
    expect((await stored("data:discord:5")).data.rosterCard.text).toBe(rosterCard.text);
    await send({ type: 5, data: { custom_id: "char:2:Pal", components: [{ component: { custom_id: "name", value: "Pal" } }, { component: { custom_id: "ilvl", value: "1610" } }] }, message: { id: "m", flags: 64 | 32768 } });
    expect(shown(calls.at(-1)!.body)).toBe("New title\nCharacter\n<:breaker:9> Lights|1770|\n<:bard:9> Pal|1610|");
    await send({ type: 2, data: { name: "sync" } });
    expect(shown(calls.at(-2)!.body)).toBe("New title\nCharacter\n<:breaker:9> Lights|1800|\n<:bard:9> Pal|1610|");
  });

  it("/sync also works with an empty planner", async () => {
    await kv.put("data:discord:5", JSON.stringify({ data: { rosterCard: { text: ":bard: Pal - 1", editedAt: 1 } }, updatedAt: "" }));
    await send({ type: 2, data: { name: "roster" } });
    await save(":bard: Pal - 2");
    expect((await send({ type: 2, data: { name: "sync" } })).data.content).toContain("latest text");
    expect(shown(calls.at(-1)!.body)).toContain("Pal|2|");
  });

  it("update posted rosters only when the text changes, and forget deleted messages", async () => {
    await send({ type: 2, data: { name: "roster" } });
    calls = [];
    await updatePosts(env, "discord:5", { planner: planner(1770) }, deps);
    await updatePosts(env, "nobody", { planner: planner(1770) }, deps);
    expect(calls).toEqual([]);
    await updatePosts(env, "discord:5", { planner: planner(1780) }, deps);
    expect(calls).toHaveLength(1);
    expect(shown(calls[0].body)).toContain("Lights|1780|");
    expect(calls[0].body.components).toEqual([]);
    answer = () => new Response("", { status: 500 });
    await updatePosts(env, "discord:5", { planner: planner(1790) }, deps);
    expect(await stored("rosterposts:discord:5")).toHaveLength(1);
    answer = () => new Response("", { status: 404 });
    await updatePosts(env, "discord:5", { planner: planner(1790) }, deps);
    expect(await stored("rosterposts:discord:5")).toBeNull();
  });

  it("don't undo a newer edit made in Discord", async () => {
    await kv.put(`session:${SID}`, JSON.stringify({ user: { sub: "discord:5", email: "", name: "", picture: "" }, created: 0 }));
    await save("from Discord");
    const put = async (rosterCard: unknown) =>
      (await (await handleData(new Request(`${ORIGIN}/api/data`, { method: "PUT", headers: { cookie: `lah_session=${SID}`, origin: ORIGIN }, body: JSON.stringify({ data: { rosterCard, notepad: "new" } }) }), env)).json()).data;
    expect(await put({ text: "old tab", editedAt: 5 })).toMatchObject({ rosterCard: { text: "from Discord" }, notepad: "new" });
    await new Promise((r) => setTimeout(r, 5));
    expect((await put({ text: "newer", editedAt: Date.now() })).rosterCard.text).toBe("newer");
  });
});

describe("a first save on the site", () => {
  it("brings along the roster written in Discord", async () => {
    await kv.put("data:guest:6", JSON.stringify({ data: { rosterCard: { text: "from Discord", editedAt: 50 } }, updatedAt: "" }));
    await kv.put("rosterposts:guest:6", JSON.stringify([{ channel: "c", message: "m", sent: "" }]));
    await kv.put(`session:${SID}`, JSON.stringify({ user: { sub: "discord:6", email: "", name: "", picture: "" }, created: 0 }));
    const res = await handleData(new Request(`${ORIGIN}/api/data`, { method: "PUT", headers: { cookie: `lah_session=${SID}`, origin: ORIGIN }, body: JSON.stringify({ data: { planner: planner(1700) } }) }), env);
    expect((await res.json()).data).toMatchObject({ rosterCard: { text: "from Discord" }, planner: { characters: [{ name: "Lights" }] } });
    expect(await stored("rosterposts:discord:6")).toHaveLength(1);
    expect([...kv.map.keys()].filter((k) => k.includes("guest"))).toEqual([]);
  });
});

describe("bot set-up", () => {
  it("registers the commands and uploads the icons over a few runs, then does nothing", async () => {
    await kv.delete("bot:setup");
    const have: { id: string; name: string }[] = [];
    answer = (method, path) => {
      if (!path.endsWith("/emojis")) return ok();
      if (method === "GET") return ok({ items: have });
      const e = { id: String(have.length + 1), name: calls.at(-1)!.body.name };
      have.push(e);
      return ok(e);
    };
    await setupBot(env, deps);
    expect(calls.length).toBeLessThan(50);
    await setupBot(env, deps);
    expect(have).toHaveLength(CLASSES.length + 3);
    calls = [];
    await setupBot(env, deps);
    expect(calls).toEqual([]);
  });

  it("has a picture for every class", () => {
    for (const role of ["cpdps", "cpsupport", "cpnone"]) expect(existsSync(`public/classes/emoji/${role}.png`)).toBe(true);
    for (const c of CLASSES) {
      expect(existsSync(`public/classes/emoji/${emojiName(c.name)}.png`), c.name).toBe(true);
      expect(emojiName(c.name)).toMatch(/^\w{2,32}$/);
    }
  });

  it("makes a table with level columns, and falls back to text when it doesn't fit", () => {
    const id = "1234567890123456789";
    const emojis = { "Guardian Knight": id, cpdps: id, cpnone: id };
    const roster = (n: number) => ({ rosterCard: { text: `---A---\n${Array.from({ length: n }, (_, i) => `:guardianknight: Name${i}${i % 2 ? " - 1700" : " :dps: 5"}`).join("\n")}\n---B---\nhello` } });
    const { fields } = rosterEmbed(roster(30), emojis)!;
    expect(fields.slice(0, 4).map((f) => f.name)).toEqual(["A", "Item level", "Combat power", "\u200b"]);
    expect(fields.at(-1)).toEqual({ name: "B", value: "hello", inline: false });
    for (const f of fields) expect(f.value.length).toBeLessThanOrEqual(1024);
    // An icon on every line of every column keeps the rows level.
    for (const f of fields.filter((f) => f.inline)) for (const line of f.value.split("\n")) expect(line).toContain("<:");
    for (let i = 0; i < fields.length - 1; i += 3) expect(new Set(fields.slice(i, i + 3).map((f) => f.value.split("\n").length)).size).toBe(1);
    expect(rosterEmbed(roster(70), emojis)).toBeNull();
    expect(rosterEmbed({ rosterCard: { text: " " } }, emojis)).toBeNull();
  });

  it("Phone view privately shows anyone's table with one character per line", async () => {
    const emojis = { Bard: "1", Reaper: "2", cpdps: "3", cpsupport: "4", cpnone: "5" };
    const text = "Me\n\n---MAIN---\n:bard: Pal - 1700 :support: 45\n:reaper: Solo\n\n---Bench---\n:reaper: Ren - 1650\n\nbye";
    const embed = rosterEmbed({ rosterCard: { text } }, emojis)!;
    const menu = (embeds: unknown[]) => send({ type: 2, data: { name: "Phone view", target_id: "m", resolved: { messages: { m: { embeds } } } }, member: { user: { id: "8", username: "other" } } });
    const res = await menu([embed]);
    expect(res).toMatchObject({ type: 4, data: { flags: 64 } });
    expect(res.data.embeds.map((e: any) => e.description)).toEqual(["Me\n\n**MAIN**\n<:bard:1> Pal · 1700 · <:cpsupport:4>45\n<:reaper:2> Solo\n\n**Bench**\n<:reaper:2> Ren · 1650\nbye"]);
    expect((await menu([])).data).toMatchObject({ content: expect.stringContaining("/roster"), flags: 64 });
    expect(calls).toEqual([]);
    const long = { description: "", fields: Array.from({ length: 6 }, () => ({ name: "x", value: "y".repeat(900), inline: true })) };
    for (const e of phoneEmbeds(long)!) expect(e.description.length).toBeLessThanOrEqual(4096);
  });

  it("uses short combat power icons when a roster gets too long", () => {
    const text = Array.from({ length: 24 }, (_, i) => `:guardianknight: Character${i} - 1700 :dps: 4500`).join("\n");
    const id = "1234567890123456789";
    const out = rosterMessage({ rosterCard: { text } }, { "Guardian Knight": id, cpdps: id })!;
    expect(out).toContain("⚔️ 4500");
    expect(out.endsWith("…")).toBe(false);
    expect(rosterMessage({ rosterCard: { text: "a :dps: 5" } }, { cpdps: id })).toBe(`a <:cpdps:${id}>5`);
  });

  it("keeps long rosters within Discord's limit", () => {
    const text = Array.from({ length: 60 }, (_, i) => `:guardianknight: Character${i} - 1700`).join("\n");
    const out = rosterMessage({ rosterCard: { text } }, { "Guardian Knight": "1234567890123456789" })!;
    expect(out.length).toBeLessThanOrEqual(2000);
    expect(out.endsWith("…")).toBe(true);
  });
});
