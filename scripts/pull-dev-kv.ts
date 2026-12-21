// Copies the live site-wide content (TL;DR notes and their images, news TL;DRs, guides, balance) from the production KV
// into the local store `npm run dev` uses (.wrangler/vite-dev-kv.json), so localhost shows the same notes as the site.
// Only reads from production. User data (sessions, profiles, friends, shares) is never copied.
// Needs `npx wrangler login`. Run: `npm run dev:pull`
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const KEYS = ["tldr", "newstldr", "autotldr", "guides", "raidguides", "globalbalance"];
const PREFIXES = ["tldrimg:"];
const OUT = new URL("../.wrangler/vite-dev-kv.json", import.meta.url);

const wrangler = (...args: string[]) =>
  execFileSync("npx", ["--no-install", "wrangler", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
/** Wrangler may print a banner before its JSON. */
const jsonOf = <T>(out: string): T => JSON.parse(out.slice(out.search(/[[{]/)));

const spaces = jsonOf<{ id: string; title: string }[]>(wrangler("kv", "namespace", "list"));
// Wrangler names the namespace it creates "<worker name>-<binding>", e.g. lostarkhub-lah-kv.
const worker = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "")).name as string;
const ns = spaces.find((n) => n.title === `${worker}-lah-kv`);
if (!ns) throw new Error(`No LAH_KV namespace found among: ${spaces.map((n) => n.title).join(", ")}`);
const kv = ["--namespace-id", ns.id, "--remote"];

const keys = [...KEYS];
for (const prefix of PREFIXES) keys.push(...jsonOf<{ name: string }[]>(wrangler("kv", "key", "list", ...kv, "--prefix", prefix)).map((k) => k.name));

const local: Record<string, string> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
let copied = 0;
for (const key of keys) {
  let value: string;
  try {
    value = wrangler("kv", "key", "get", key, ...kv, "--text");
  } catch {
    continue; // not set on the live site
  }
  if (!value.trim() || value.includes("Value not found")) continue;
  local[key] = value;
  copied++;
  process.stdout.write(`\r${copied} copied`);
}
mkdirSync(new URL(".", OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(local));
console.log(`\nCopied ${copied} keys from ${ns.title} into ${OUT.pathname}`);
