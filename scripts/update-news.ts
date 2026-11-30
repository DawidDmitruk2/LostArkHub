// Refreshes the bundled news fallback: `npm run news:update`
import { writeFileSync } from "node:fs";
import { NEWS_SOURCE, parseNews } from "../src/lib/news.ts";

const res = await fetch(NEWS_SOURCE, { headers: { "user-agent": "Mozilla/5.0 (compatible; LostArkHub/1.0)" } });
if (!res.ok) throw new Error(`Upstream responded ${res.status}`);
const items = parseNews(await res.text());
if (!items.length) throw new Error("No news items parsed; the page layout may have changed.");
const out = new URL("../src/data/news-snapshot.json", import.meta.url);
writeFileSync(out, JSON.stringify({ source: NEWS_SOURCE, fetchedAt: new Date().toISOString(), items }, null, 2) + "\n");
console.log(`Saved ${items.length} items to ${out.pathname}`);
