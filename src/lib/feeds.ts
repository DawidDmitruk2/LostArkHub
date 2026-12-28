/** Parsers for the Korean Lost Ark feeds shown on the News page: official YouTube livestreams and balance notices. */

/** Official 로스트아크 LOST ARK YouTube channel (youtube.com/@LOSTARK_KR). */
export const KR_YOUTUBE_CHANNEL = "UCL3gnarNIeI_M0cFxjNYdAA";
export const KR_YOUTUBE_FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${KR_YOUTUBE_CHANNEL}`;
export const KR_YOUTUBE_STREAMS = "https://www.youtube.com/@LOSTARK_KR/streams";

export const KR_NOTICE_ORIGIN = "https://lostark.game.onstove.com";
/** Korean notices whose text mentions 밸런스 ("balance"). */
export const KR_BALANCE_SEARCH = `${KR_NOTICE_ORIGIN}/News/Notice/List?searchtype=1&searchtext=${encodeURIComponent("밸런스")}`;

export interface Video {
  id: string;
  title: string;
  url: string;
  published: string;
  thumbnail: string;
  views: number;
}

export interface Notice {
  title: string;
  /** Rough English label for the Korean title. */
  label: string;
  url: string;
  /** ISO timestamp. */
  date: string;
}

export const MAXROLL_NEWS = "https://maxroll.gg/lost-ark/news";

/** A balance patch: Maxroll's English write-up, or the Korean notice (read through Google Translate) when Maxroll hasn't covered it yet. */
export interface BalancePatch {
  title: string;
  /** ISO date or timestamp. */
  date: string;
  url: string;
  source: "maxroll" | "korea";
  image?: string;
  /** For Korean notices: the original page and its Korean title. */
  original?: string;
  koreanTitle?: string;
}

export interface FeedPayload<T> {
  source: string;
  fetchedAt: string;
  items: T[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
const text = (s: string | undefined) => decode((s ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

/** Titles of the channel's broadcasts, e.g. "[LIVE] 로스트아크 On Air l 2026.11.20 19:00". */
export const isLivestream = (title: string) => /\blive\b|on\s*air|라이브|생방송|로아온|loa\s*on/i.test(title);

/** Parse a YouTube channel Atom feed. */
export function parseYouTubeFeed(xml: string): Video[] {
  return xml
    .split(/<entry>/)
    .slice(1)
    .map((entry): Video | null => {
      const id = /<yt:videoId>([^<]+)<\/yt:videoId>/.exec(entry)?.[1];
      if (!id) return null;
      return {
        id,
        title: text(/<title>([\s\S]*?)<\/title>/.exec(entry)?.[1]),
        url: `https://www.youtube.com/watch?v=${id}`,
        published: /<published>([^<]+)<\/published>/.exec(entry)?.[1] ?? "",
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        views: Number(/<media:statistics views="(\d+)"/.exec(entry)?.[1] ?? 0),
      };
    })
    .filter((v): v is Video => v !== null);
}

const MONTH_DAY = /(\d{1,2})월\s*(\d{1,2})일/;

/** Short English label for common Korean notice titles. */
export function noticeLabel(title: string): string {
  const md = MONTH_DAY.exec(title);
  const when = md ? `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(md[1]) - 1]} ${Number(md[2])} ` : "";
  if (/밸런스/.test(title)) return `${when}Balance update`.trim();
  if (/업데이트 내역/.test(title)) return `${when}Update notes`;
  if (/개편/.test(title)) return "Upcoming changes preview";
  if (/디렉터/.test(title)) return "Director's letter";
  if (/라이브 방송/.test(title)) return `${when}Livestream announcement`.trim();
  if (/업데이트/.test(title)) return `${when}Update`.trim();
  return "Notice";
}

/** Parse the Stove notice list; maintenance and shop notices are skipped. */
export function parseKrNotices(html: string): Notice[] {
  const out: Notice[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<a href="(\/News\/Notice\/Views\/(\d+))[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
    const [, path, id, body] = m;
    const title = text(/class="list__title">([\s\S]*?)<\/span>/.exec(body)?.[1]);
    const category = text(/class="list__category"[^>]*>([\s\S]*?)<\/div>/.exec(body)?.[1]);
    const date = /data-utc="([^"]+)"/.exec(body)?.[1] ?? "";
    if (!title || seen.has(id)) continue;
    if (/점검|상점/.test(category) || /점검/.test(title)) continue;
    if (!/업데이트|밸런스|개편|디렉터/.test(title)) continue;
    seen.add(id);
    out.push({ title, label: noticeLabel(title), url: KR_NOTICE_ORIGIN + path, date });
  }
  return out;
}

/** Google Translate rejects addresses with raw spaces, so the URL is normalized first. */
export const translateUrl = (url: string) => `https://translate.google.com/translate?sl=ko&tl=en&u=${encodeURIComponent(new URL(url).href)}`;

/** Korean sites open through Google Translate; every other link is returned as it is. */
export function englishUrl(url: string): string {
  try {
    const host = new URL(url).hostname;
    return /\.kr$|(^|\.)(loagg\.com|loaup\.com|loavesting\.com|iloa\.gg|onstove\.com)$/.test(host) ? translateUrl(url) : url;
  } catch {
    return url;
  }
}

const isBalanceArticle = (title: string, href: string) => /balance/i.test(title) || /balance/i.test(href);

/**
 * Balance-patch articles from Maxroll's Lost Ark news page, newest first. Reads the article data embedded in the page,
 * which has the real publish dates (the visible cards only show when an article was last updated).
 */
export function parseMaxrollBalance(html: string): BalancePatch[] {
  const out = new Map<string, BalancePatch>();
  for (const post of html.split('"post_title":"').slice(1)) {
    const title = text(/^((?:[^"\\]|\\.)*)"/.exec(post)?.[1].replace(/\\(.)/g, "$1"));
    const url = /"permalink":"(https:\/\/maxroll\.gg\/lost-ark\/news\/[^"#?]+)"/.exec(post)?.[1];
    const published = Number(/"post_date_unix":(\d+)/.exec(post)?.[1]);
    if (!title || !url || !published || out.has(url) || !isBalanceArticle(title, url)) continue;
    const image = /"source_url":"(https:[^"]+)"/.exec(post)?.[1];
    out.set(url, { title, date: new Date(published * 1000).toISOString(), url, source: "maxroll", ...(image ? { image } : {}) });
  }
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** How far after a Korean notice Maxroll's write-up may be dated and still count as covering it (and how far before). */
const COVER_BEFORE = 3 * 86_400_000;

/**
 * Maxroll's balance articles, with the newest Korean balance notice put first (as a translated link)
 * when Maxroll has no article from around or after its date yet. If Maxroll couldn't be read just now it may well have
 * one, so the patch then links to Maxroll's news page instead.
 */
export function mergeBalance(maxroll: BalancePatch[], korean: Notice[], maxrollRead = true): BalancePatch[] {
  const newestKr = [...korean].sort((a, b) => b.date.localeCompare(a.date))[0];
  const newestMx = maxroll[0] ? new Date(maxroll[0].date).getTime() : 0;
  const out = [...maxroll];
  if (newestKr && new Date(newestKr.date).getTime() - COVER_BEFORE > newestMx) {
    if (!maxrollRead) return [{ title: newestKr.label, date: newestKr.date, url: MAXROLL_NEWS, source: "maxroll" }, ...out];
    out.unshift({
      title: newestKr.label,
      date: newestKr.date,
      url: translateUrl(newestKr.url),
      source: "korea",
      original: newestKr.url,
      koreanTitle: newestKr.title,
    });
  }
  return out;
}

/** A broadcast that is on air now, or scheduled to start. */
export interface LiveStream {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  state: "live" | "upcoming";
  /** ISO time it started (live) or is scheduled to start (upcoming). */
  start: string;
}

/** Video ids on the channel's /streams tab, in page order (newest and scheduled first), without repeats. */
export function parseStreamsPageIds(html: string, limit = 3): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/"videoId":"([\w-]{11})"/g)) {
    if (!out.includes(m[1])) out.push(m[1]);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Live state of one YouTube watch page: on air now, scheduled for later, or neither (null).
 * Reads `liveBroadcastDetails` (isLiveNow, startTimestamp, endTimestamp) from the page data.
 */
export function parseLiveDetails(html: string, id: string, now = Date.now()): LiveStream | null {
  const raw = /"liveBroadcastDetails":(\{[^}]*\})/.exec(html)?.[1];
  if (!raw) return null;
  let d: { isLiveNow?: boolean; startTimestamp?: string; endTimestamp?: string };
  try {
    d = JSON.parse(raw) as typeof d;
  } catch {
    return null;
  }
  if (d.endTimestamp) return null;
  const start = d.startTimestamp ? new Date(d.startTimestamp) : null;
  const upcoming = /"isUpcoming":true/.test(html) || (!!start && start.getTime() > now);
  const state = d.isLiveNow ? "live" : upcoming ? "upcoming" : null;
  if (!state) return null;
  // A schedule left in the past for over a day is a stream that never happened.
  if (state === "upcoming" && start && start.getTime() < now - 86_400_000) return null;
  const title = text(/<meta name="title" content="([^"]*)"/.exec(html)?.[1]) || text(/<title>([\s\S]*?)<\/title>/.exec(html)?.[1]).replace(/ - YouTube$/, "");
  return {
    id,
    title,
    url: `https://www.youtube.com/watch?v=${id}`,
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    state,
    start: start && !Number.isNaN(start.getTime()) ? start.toISOString() : "",
  };
}
