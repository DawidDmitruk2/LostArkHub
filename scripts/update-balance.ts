// Refreshes the bundled Maxroll balance-patch fallback: `npm run balance:update`
import { writeFileSync } from "node:fs";
import { MAXROLL_NEWS, parseMaxrollBalance } from "../src/lib/feeds.ts";

const res = await fetch(MAXROLL_NEWS, { headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)" } });
if (!res.ok) throw new Error(`Maxroll responded ${res.status}`);
const items = parseMaxrollBalance(await res.text()).slice(0, 12);
if (!items.length) throw new Error("No balance patches parsed; the page layout may have changed.");
const out = new URL("../src/data/maxroll-balance-snapshot.json", import.meta.url);
writeFileSync(out, JSON.stringify({ fetchedAt: new Date().toISOString(), items }, null, 1) + "\n");
console.log(`Saved ${items.length} patches to ${out.pathname}`);
