import type { ReactNode } from "react";

const URL_RE = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g;

/** Every http(s) link in a piece of text. */
export const findLinks = (text: string) => [...new Set(text.match(URL_RE) ?? [])];

const NAMED_RE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;

const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60);

/**
 * Links in a piece of text with a label to show. Discord-style `[label](https://…)` links use their label;
 * bare URLs show a shortened address. Duplicates (same label and URL) are listed once.
 */
export function findNamedLinks(text: string): { label: string; url: string }[] {
  const out: { label: string; url: string }[] = [];
  const seen = new Set<string>();
  const add = (label: string, url: string) => {
    const key = `${label}\n${url}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ label, url });
  };
  const found: { at: number; label: string; url: string }[] = [];
  // Blank out named links so their URLs aren't picked up again as bare links.
  const rest = text.replace(NAMED_RE, (m, label: string, url: string, at: number) => {
    found.push({ at, label: label.trim() || shortUrl(url), url });
    return " ".repeat(m.length);
  });
  for (const m of rest.matchAll(URL_RE)) found.push({ at: m.index ?? 0, label: shortUrl(m[0]), url: m[0] });
  found.sort((a, b) => a.at - b.at).forEach((f) => add(f.label, f.url));
  return out;
}

/** Text with its http(s) links turned into anchors that open in a new tab. Newlines are kept by CSS (white-space: pre-wrap). */
export function linkify(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    out.push(
      <a key={i} href={m[0]} target="_blank" rel="noopener noreferrer nofollow">
        {m[0]}
      </a>,
    );
    last = i + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export type NoteSegment = { at: number; text: string } | { at: number; text: string; label: string; url: string };

/**
 * Splits note text into plain runs and links, each with its position in the text. `[label](https://…)` becomes a link
 * shown as its label; bare URLs are links shown as written. `text` is always the exact source slice.
 */
export function noteSegments(text: string): NoteSegment[] {
  const links: { at: number; text: string; label: string; url: string }[] = [];
  const rest = text.replace(NAMED_RE, (m, label: string, url: string, at: number) => {
    links.push({ at, text: m, label: label.trim() || shortUrl(url), url });
    return " ".repeat(m.length);
  });
  for (const m of rest.matchAll(URL_RE)) links.push({ at: m.index ?? 0, text: m[0], label: m[0], url: m[0] });
  links.sort((a, b) => a.at - b.at);
  const out: NoteSegment[] = [];
  let last = 0;
  for (const l of links) {
    if (l.at > last) out.push({ at: last, text: text.slice(last, l.at) });
    out.push(l);
    last = l.at + l.text.length;
  }
  if (last < text.length) out.push({ at: last, text: text.slice(last) });
  return out;
}
