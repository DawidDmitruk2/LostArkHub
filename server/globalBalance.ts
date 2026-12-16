/**
 * Works out which Korean balance patch is live on global. The cron trigger in wrangler.jsonc runs this every 30 minutes:
 * each new official post is compared once with the Korean patches that global doesn't have yet (Maxroll's write-ups). A
 * match is saved with the weekly reset of the update's day, and the Balance patches tab marks it from that moment on.
 *
 * KV `globalbalance`: { matches, checked }, see GlobalBalanceState.
 */
import { GLOBAL_BALANCE } from "../src/data/globalBalance.ts";
import { RESET_SCHEDULE } from "../src/data/resets.ts";
import { MATCH_SHARE, patchShare } from "../src/lib/balanceMatch.ts";
import { MAXROLL_NEWS, parseMaxrollBalance, type BalancePatch } from "../src/lib/feeds.ts";
import { htmlToText, type NewsItem } from "../src/lib/news.ts";
import { DAY, nextWeeklyReset } from "../src/lib/resets.ts";
import { json, type KV } from "./api.ts";
import { fetchPage, readPost } from "./autoTldr.ts";

export const GLOBAL_BALANCE_KEY = "globalbalance";
const MAX_AGE_MS = 30 * DAY;
const MAX_CHECKED = 50;
const MAX_MATCHES = 10;

interface Match {
  /** Maxroll's article on the Korean patch. */
  url: string;
  /** Name of the global update that brings it over. */
  update: string;
  /** The update's full release notes, or the news post when it doesn't link to any. */
  link: string;
  /** ISO time of the weekly reset it goes live with. */
  liveAt: string;
}

interface GlobalBalanceState {
  /** Newest last. */
  matches: Match[];
  /** Official posts already compared. */
  checked: string[];
}

async function readState(kv: KV): Promise<GlobalBalanceState> {
  let stored: Partial<GlobalBalanceState> | null = null;
  try {
    stored = JSON.parse((await kv.get(GLOBAL_BALANCE_KEY)) ?? "null");
  } catch {
    // Unreadable record: start over.
  }
  return { matches: stored?.matches ?? [], checked: stored?.checked ?? [] };
}

/** The weekly reset an update goes live with: on the day its downtime is announced for, else the first one from the post's day on. */
export function updateReset(postDate: string, text: string): Date {
  const posted = new Date(`${postDate}T00:00:00Z`);
  let day = posted;
  const said = /downtime will begin on (?:[a-z]+day,? )?([a-z]+ \d{1,2})\b/i.exec(text)?.[1];
  if (said) {
    const d = new Date(`${said}, ${posted.getUTCFullYear()} 00:00:00 UTC`);
    // Posted in December for January.
    if (d.getTime() < posted.getTime() - 180 * DAY) d.setUTCFullYear(d.getUTCFullYear() + 1);
    if (d.getTime() >= posted.getTime()) day = d;
  }
  return nextWeeklyReset(new Date(day.getTime() - 1), RESET_SCHEDULE);
}

const articleText = (html: string) => htmlToText(html.slice(Math.max(0, html.indexOf("<article"))));

/** Compares the newest unchecked official post with the Korean patches. Returns that post's URL, or null when there is nothing to do. */
export async function updateGlobalBalance(
  env: { LAH_KV?: KV },
  items: NewsItem[],
  deps: { getPage?: (url: string) => Promise<string>; now?: () => number } = {},
): Promise<string | null> {
  if (!env.LAH_KV) return null;
  const getPage = deps.getPage ?? fetchPage;
  const now = deps.now?.() ?? Date.now();
  const state = await readState(env.LAH_KV);
  const item = items.find(({ url, date }) => date && now - Date.parse(date) < MAX_AGE_MS && !state.checked.includes(url));
  if (!item) return null;

  // A page that can't be read throws, and the post is tried again next run.
  const patches = parseMaxrollBalance(await getPage(MAXROLL_NEWS));
  if (!patches.length) throw new Error("No balance patches found on Maxroll; its page layout may have changed");
  const newest = state.matches.at(-1)?.url ?? GLOBAL_BALANCE.url;
  const since = patches.find((p) => p.url === newest)?.date ?? "";
  const candidates = patches.filter((p) => p.date > since && p.date.slice(0, 10) <= item.date);

  if (candidates.length) {
    const { text, source } = await readPost(item.url, getPage);
    const match = await findPatch(candidates, text, getPage);
    if (match) {
      const update = item.title.replace(/\s*release notes\s*$/i, "");
      state.matches = [...state.matches, { url: match.url, update, link: source?.url ?? item.url, liveAt: updateReset(item.date, text).toISOString() }].slice(-MAX_MATCHES);
    }
  }
  state.checked = [...state.checked, item.url].slice(-MAX_CHECKED);
  await env.LAH_KV.put(GLOBAL_BALANCE_KEY, JSON.stringify(state));
  return item.url;
}

/** The newest of the patches (given newest first) that the release notes contain. */
async function findPatch(patches: BalancePatch[], notes: string, getPage: (url: string) => Promise<string>): Promise<BalancePatch | null> {
  for (const p of patches) if (patchShare(articleText(await getPage(p.url)), notes) >= MATCH_SHARE) return p;
  return null;
}

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** GET /api/balance/global  The Korean patch that is live on global now, in the shape of GLOBAL_BALANCE. */
export async function handleGlobalBalance(env: { LAH_KV?: KV }, now = Date.now()): Promise<Response> {
  const state = env.LAH_KV ? await readState(env.LAH_KV) : null;
  const live = state?.matches.filter((m) => Date.parse(m.liveAt) <= now).at(-1);
  return json(live ? { url: live.url, update: live.update, date: dateFmt.format(new Date(live.liveAt)).replace(",", ""), link: live.link } : GLOBAL_BALANCE);
}
