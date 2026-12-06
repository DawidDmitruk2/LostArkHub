#!/usr/bin/env node
/**
 * Handle data requests from users (GDPR copy / deletion) against the live KV store, through Wrangler.
 * Needs `npx wrangler login` first.
 *
 *   node scripts/account.mjs find   <who>               show the matching account(s)
 *   node scripts/account.mjs export <who> [file.json]   write a copy of everything stored for the account
 *   node scripts/account.mjs delete <who> --yes         delete it (the same as the site's "Delete account" button)
 *
 * <who> is an email (found only while the person has a sign-in under 30 days old), a friend code (e.g. ABCD2345)
 * or an account id (e.g. 1234567890 for Google, discord:1234 for Discord).
 * Set LAH_KV_ID to use another namespace than the live one.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const NAMESPACE = process.env.LAH_KV_ID ?? "9242868989844a1bb0c720e1ab4fd8af"; // lostarkhub-lah-kv
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;

function wrangler(args) {
  return execFileSync("npx", ["--no-install", "wrangler", "kv", ...args, "--namespace-id", NAMESPACE, "--remote"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Wrangler's JSON output, without any banner lines around it. */
const parseJson = (out) => JSON.parse(out.slice(Math.min(...["[", "{"].map((c) => out.indexOf(c)).filter((i) => i >= 0))));

const listKeys = (prefix) => parseJson(wrangler(["key", "list", "--prefix", prefix])).map((k) => k.name);

function withFile(content, fn) {
  const dir = mkdtempSync(join(tmpdir(), "lah-"));
  try {
    const file = join(dir, "keys.json");
    writeFileSync(file, JSON.stringify(content));
    return fn(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** key -> parsed JSON (or raw string), null when missing. */
function getMany(keys) {
  if (!keys.length) return {};
  const raw = withFile(keys, (file) => parseJson(wrangler(["bulk", "get", file])));
  const out = {};
  for (const k of keys) {
    const v = raw[k]?.value ?? raw[k] ?? null;
    if (v === null || v === undefined) out[k] = null;
    else {
      try {
        out[k] = typeof v === "string" ? JSON.parse(v) : v;
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

/** All live sessions, as { id, user, created }. */
function allSessions() {
  const keys = listKeys("session:");
  const values = getMany(keys);
  return keys.filter((k) => values[k]?.user).map((k) => ({ id: k.slice("session:".length), ...values[k] }));
}

/** Account ids matching <who>, plus the sessions we already read. */
function resolve(who) {
  if (CODE.test(who.toUpperCase())) {
    const sub = getMany([`code:${who.toUpperCase()}`])[`code:${who.toUpperCase()}`];
    return { subs: sub ? [String(sub)] : [], sessions: null };
  }
  if (who.includes("@")) {
    const sessions = allSessions();
    const subs = [...new Set(sessions.filter((s) => s.user.email?.toLowerCase() === who.toLowerCase()).map((s) => s.user.sub))];
    return { subs, sessions };
  }
  return { subs: [who], sessions: null };
}

function gather(sub, sessions) {
  const v = getMany([`profile:${sub}`, `data:${sub}`, `friends:${sub}`, `sessions:${sub}`]);
  const mine = (sessions ?? allSessions()).filter((s) => s.user.sub === sub).sort((a, b) => b.created - a.created);
  const friendSubs = Array.isArray(v[`friends:${sub}`]) ? v[`friends:${sub}`] : [];
  const friendProfiles = getMany(friendSubs.map((s) => `profile:${s}`));
  const user = mine[0]?.user;
  return {
    sub,
    exists: !!(v[`profile:${sub}`] || v[`data:${sub}`] || mine.length),
    profile: v[`profile:${sub}`],
    data: v[`data:${sub}`],
    friendSubs,
    friendCodes: friendSubs.map((s) => friendProfiles[`profile:${s}`]?.code ?? "(deleted account)"),
    sessionIds: [...new Set([...mine.map((s) => s.id), ...(Array.isArray(v[`sessions:${sub}`]) ? v[`sessions:${sub}`] : [])])],
    liveSessions: mine,
    account: {
      id: sub,
      provider: sub.startsWith("discord:") ? "discord" : "google",
      name: user?.name ?? v[`profile:${sub}`]?.name ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      picture: user?.picture ?? v[`profile:${sub}`]?.picture ?? null,
    },
  };
}

function summary(a) {
  const d = a.data?.data ?? {};
  return [
    `account   ${a.account.id} (${a.account.provider})`,
    `name      ${a.account.name ?? "-"}`,
    `email     ${a.account.email ?? "- (no sign-in in the last 30 days)"}`,
    `code      ${a.profile?.code ?? "-"}`,
    `friends   ${a.friendSubs.length}`,
    `synced    ${Object.keys(d).join(", ") || "nothing"}${a.data?.updatedAt ? ` (updated ${a.data.updatedAt})` : ""}`,
    `sign-ins  ${a.liveSessions.length} active`,
  ].join("\n");
}

function exportJson(a) {
  return {
    exportedAt: new Date().toISOString(),
    site: "Lost Ark Hub",
    account: a.account,
    profile: { friendCode: a.profile?.code ?? null },
    friends: a.friendCodes,
    syncedData: a.data ? { updatedAt: a.data.updatedAt ?? null, ...a.data.data } : null,
    activeSignIns: a.liveSessions.map((s) => ({ startedAt: new Date(s.created).toISOString() })),
    notes: [
      "Friends are listed by friend code; other people's account details are not included.",
      "Shared raid group links are not tied to an account, so they are not part of this export.",
      "Data saved only in your browser is not stored on our servers.",
    ],
  };
}

function del(a) {
  const keys = [`data:${a.sub}`, `profile:${a.sub}`, `friends:${a.sub}`, `sessions:${a.sub}`, ...a.sessionIds.map((id) => `session:${id}`)];
  const code = a.profile?.code;
  if (code && getMany([`code:${code}`])[`code:${code}`] === a.sub) keys.push(`code:${code}`);
  withFile(keys, (file) => wrangler(["bulk", "delete", file, "--force"]));
  return keys;
}

const [cmd, who, ...rest] = process.argv.slice(2);
if (!["find", "export", "delete"].includes(cmd) || !who) {
  console.error("usage: node scripts/account.mjs find|export|delete <email | friend code | account id> [file.json] [--yes]");
  process.exit(2);
}

const { subs, sessions } = resolve(who.trim());
const accounts = subs.map((s) => gather(s, sessions)).filter((a) => a.exists);
if (!accounts.length) {
  console.error(`No account found for ${who}.${who.includes("@") ? " Emails are only found while the person has signed in within 30 days; ask for their friend code." : ""}`);
  process.exit(1);
}
if (accounts.length > 1 && cmd !== "find") {
  console.error(`${accounts.length} accounts match ${who} (e.g. Google and Discord). Use the account id:\n`);
  accounts.forEach((a) => console.error(summary(a) + "\n"));
  process.exit(1);
}

if (cmd === "find") accounts.forEach((a) => console.log(summary(a) + "\n"));
else if (cmd === "export") {
  const file = rest.find((r) => !r.startsWith("--")) ?? `lostarkhub-data-${accounts[0].profile?.code ?? "export"}.json`;
  writeFileSync(file, JSON.stringify(exportJson(accounts[0]), null, 2) + "\n");
  console.log(summary(accounts[0]) + `\n\nwrote ${file}`);
} else {
  console.log(summary(accounts[0]));
  if (!rest.includes("--yes")) {
    console.log("\nNot deleted. Run again with --yes to delete this account.");
    process.exit(0);
  }
  const keys = del(accounts[0]);
  console.log(`\ndeleted ${keys.length} keys: ${keys.map((k) => k.replace(/:.{24,}$/, (m) => m.slice(0, 13) + "…")).join(", ")}`);
}
