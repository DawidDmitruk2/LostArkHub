import type { ReactNode } from "react";
import { linkify } from "./linkify";

/**
 * A tiny, safe subset of Markdown for notes, rendered straight to React elements (no HTML strings):
 *   ## Heading      - item / • item (dot list)      **bold**  *italic*  ++bigger text++  links
 * Blank lines separate paragraphs; single newlines stay as line breaks.
 */

const INLINE_RE = /\*\*(.+?)\*\*|\+\+(.+?)\+\+|\*(?!\s)(.+?)\*/g;

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(...linkify(text.slice(last, at)));
    const k = `${key}-${i++}`;
    if (m[1] !== undefined) out.push(<strong key={k}>{inline(m[1], k)}</strong>);
    else if (m[2] !== undefined)
      out.push(
        <span key={k} className="md-big">
          {inline(m[2], k)}
        </span>,
      );
    else out.push(<em key={k}>{inline(m[3], k)}</em>);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(...linkify(text.slice(last)));
  return out;
}

const BULLET_RE = /^\s*[-*•]\s+/;
const HEADING_RE = /^#{1,3}\s+/;

export function renderMarkdown(src: string): ReactNode[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];

  const flushPara = () => {
    if (!para.length) return;
    const k = `p${blocks.length}`;
    blocks.push(
      <p key={k}>
        {para.flatMap((l, i) => (i ? [<br key={`${k}-br${i}`} />, ...inline(l, `${k}-${i}`)] : inline(l, `${k}-${i}`)))}
      </p>,
    );
    para = [];
  };
  const flushList = () => {
    if (!list.length) return;
    const k = `ul${blocks.length}`;
    blocks.push(
      <ul key={k} className="bullets">
        {list.map((l, i) => (
          <li key={i}>{inline(l, `${k}-${i}`)}</li>
        ))}
      </ul>,
    );
    list = [];
  };

  for (const line of lines) {
    if (BULLET_RE.test(line)) {
      flushPara();
      list.push(line.replace(BULLET_RE, ""));
    } else if (HEADING_RE.test(line)) {
      flushPara();
      flushList();
      const k = `h${blocks.length}`;
      blocks.push(<h3 key={k}>{inline(line.replace(HEADING_RE, ""), k)}</h3>);
    } else if (!line.trim()) {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return blocks;
}

/** Editing helpers for a textarea: each returns the new text and selection. */
export interface Edit {
  text: string;
  start: number;
  end: number;
}

/** Wrap the selection in a marker (e.g. ** for bold), or unwrap it if it is already wrapped. */
export function wrapSelection(text: string, start: number, end: number, mark: string, placeholder: string): Edit {
  const before = text.slice(0, start);
  const sel = text.slice(start, end);
  const after = text.slice(end);
  if (before.endsWith(mark) && after.startsWith(mark)) {
    return { text: before.slice(0, -mark.length) + sel + after.slice(mark.length), start: start - mark.length, end: end - mark.length };
  }
  const body = sel || placeholder;
  return { text: before + mark + body + mark + after, start: start + mark.length, end: start + mark.length + body.length };
}

/** Add a line prefix (e.g. "- " for a dot list) to every selected line, or remove it if all of them already have it. */
export function prefixLines(text: string, start: number, end: number, prefix: string, test: RegExp): Edit {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const nl = text.indexOf("\n", end > start && text[end - 1] === "\n" ? end - 1 : end);
  const lineEnd = nl < 0 ? text.length : nl;
  const lines = text.slice(lineStart, lineEnd).split("\n");
  const allHave = lines.every((l) => test.test(l));
  const next = lines.map((l) => (allHave ? l.replace(test, "") : prefix + l.replace(test, ""))).join("\n");
  const out = text.slice(0, lineStart) + next + text.slice(lineEnd);
  return { text: out, start: lineStart, end: lineStart + next.length };
}

export const BULLET_PREFIX = BULLET_RE;
export const HEADING_PREFIX = HEADING_RE;
