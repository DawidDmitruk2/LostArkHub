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

export const translateUrl = (url: string) => `https://translate.google.com/translate?sl=ko&tl=en&u=${encodeURIComponent(url)}`;
