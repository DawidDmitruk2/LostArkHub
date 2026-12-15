/** Parses the official Lost Ark news listing (playlostark.com/en-us/news) into plain items. */

export const NEWS_SOURCE = "https://www.playlostark.com/en-us/news";
const ORIGIN = "https://www.playlostark.com";

export interface NewsItem {
  title: string;
  url: string;
  /** ISO date (YYYY-MM-DD) when it could be parsed, else "". */
  date: string;
  category: string;
  summary: string;
  image: string;
}

export interface NewsPayload {
  source: string;
  fetchedAt: string;
  items: NewsItem[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const text = (s: string | undefined) => decode((s ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

/** Readable text of a page fragment, keeping headings, list items and line breaks. */
export function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/\s+/g, " ")
      .replace(/<h[1-6]\b[^>]*>/gi, "\n\n## ")
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<(?:p|div|tr|br)\b[^>]*>|<\/h[1-6]>/gi, "\n")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n- ?\n+/g, "\n- ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function grab(chunk: string, re: RegExp): string | undefined {
  return re.exec(chunk)?.[1];
}

function toIsoDate(s: string): string {
  const d = new Date(`${s} 00:00:00 UTC`);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function absolute(u: string): string {
  if (u.startsWith("//")) return `https:${u}`;
  if (u.startsWith("/")) return ORIGIN + u;
  return u;
}

export function parseNews(html: string): NewsItem[] {
  const chunks = html.split(/<div class="ags-SlotModule ags-SlotModule--blog\b/).slice(1);
  const items: NewsItem[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    const href = grab(chunk, /href="([^"]*\/news\/articles\/[^"]+)"/);
    if (!href) continue;
    const url = absolute(decode(href));
    if (seen.has(url)) continue;

    const title = text(grab(chunk, /contentContainer-heading[^"]*">([\s\S]*?)<\/span>/));
    const dateText = text(grab(chunk, /contentContainer-date">([\s\S]*?)<\/span>/));
    const category =
      text(grab(chunk, /contentContainer-subheading">([\s\S]*?)<\/h4>/)) || text(grab(chunk, /aboveImageBlogTag">([\s\S]*?)<\/h4>/));
    const summary = text(grab(chunk, /contentContainer-text[^"]*">([\s\S]*?)<div class="ags-SlotModule-contentContainer-detailsLink/));
    const img = grab(chunk, /<img[^>]+src="([^"]+)"/);

    const slugTitle = url.split("/").pop()!.replace(/-/g, " ");
    seen.add(url);
    items.push({
      title: title || slugTitle.charAt(0).toUpperCase() + slugTitle.slice(1),
      url,
      date: toIsoDate(dateText),
      category,
      summary,
      image: img ? absolute(decode(img)) : "",
    });
  }
  return items;
}
