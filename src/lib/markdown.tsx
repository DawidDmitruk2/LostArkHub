import type { ReactNode } from "react";
import { linkify } from "./linkify";

/**
 * A tiny, safe subset of Markdown for notes, rendered straight to React elements (no HTML strings):
 *   # Heading  ## Smaller  ### Smallest
 *   -# subtext               small muted line, like Discord
 *   :: text                  centered line; goes before the other marks (":: ## Heading", ":: - item")
 *   ---                      horizontal line (three or more dashes alone on a line)
 *   - item / • item          dot list; indent by 2 spaces (or a tab) to nest, like Discord
 *   **bold**  *italic*  ++bigger text++
 *   [text](https://…)        link       [text](img:<id>)   opens one of the note's images
 * Line breaks, blank lines and repeated spaces all show as typed (spaces through CSS); blank lines at the very start and end are dropped.
 */

export interface RenderOptions {
  /** Called when an image link ([text](img:<id>)) is clicked. Without it, image links render as plain text. */
  onImage?: (id: string) => void;
}

const INLINE_RE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|img:[\w-]+)\)|\*\*(.+?)\*\*|\+\+(.+?)\+\+|\*(?!\s)(.+?)\*/g;

function inline(text: string, key: string, opts: RenderOptions): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(...linkify(text.slice(last, at)));
    const k = `${key}-${i++}`;
    const [, label, target, bold, big, italic] = m;
    if (label !== undefined) {
      if (target.startsWith("img:")) {
        const id = target.slice(4);
        out.push(
          opts.onImage ? (
            <button key={k} type="button" className="md-imglink" onClick={() => opts.onImage!(id)}>
              <svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true">
                <rect x="2.5" y="3.5" width="15" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <circle cx="7" cy="8" r="1.5" fill="currentColor" />
                <path d="M3 15l4.5-4.5 3 3 2.5-2.5 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
              {inline(label, k, opts)}
            </button>
          ) : (
            <span key={k}>{inline(label, k, opts)}</span>
          ),
        );
      } else {
        out.push(
          <a key={k} href={target} target="_blank" rel="noopener noreferrer nofollow">
            {inline(label, k, opts)}
          </a>,
        );
      }
    } else if (bold !== undefined) out.push(<strong key={k}>{inline(bold, k, opts)}</strong>);
    else if (big !== undefined)
      out.push(
        <span key={k} className="md-big">
          {inline(big, k, opts)}
        </span>,
      );
    else out.push(<em key={k}>{inline(italic, k, opts)}</em>);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(...linkify(text.slice(last)));
  return out;
}

const BULLET_RE = /^\s*[-*•]\s+/;
const HEADING_RE = /^(#{1,3})\s+/;
const SUBTEXT_RE = /^\s*-#\s+/;
/** The centering mark, after any indentation. */
const CENTER_RE = /^([ \t]*)::(?:[ \t]+|$)/;
const RULE_RE = /^\s*-{3,}\s*$/;

/** Indent level of a dot line: every 2 spaces (or a tab) is one level. */
const levelOf = (line: string) => Math.floor((/^[ \t]*/.exec(line)?.[0] ?? "").replace(/\t/g, "  ").length / 2);

interface ListItem {
  text: string;
  children: ListItem[];
}

/** Turn indented dot lines into a tree. A line can only nest one level deeper than the line above it. */
function listTree(lines: string[]): ListItem[] {
  const root: ListItem[] = [];
  const stack: { level: number; items: ListItem[] }[] = [{ level: -1, items: root }];
  for (const line of lines) {
    const want = levelOf(line);
    while (stack.length > 1 && stack[stack.length - 1].level >= want) stack.pop();
    const parent = stack[stack.length - 1];
    const level = Math.min(want, parent.level + 1);
    const item = { text: line.replace(BULLET_RE, ""), children: [] };
    parent.items.push(item);
    stack.push({ level, items: item.children });
  }
  return root;
}

function renderList(items: ListItem[], key: string, opts: RenderOptions, depth = 0, centered = false): ReactNode {
  return (
    <ul key={key} className={`bullets${depth ? " bullets--nested" : ""}${centered ? " md-center" : ""}`}>
      {items.map((it, i) => (
        <li key={i}>
          {inline(it.text, `${key}-${i}`, opts)}
          {it.children.length > 0 && renderList(it.children, `${key}-${i}-c`, opts, depth + 1)}
        </li>
      ))}
    </ul>
  );
}

export function renderMarkdown(src: string, opts: RenderOptions = {}): ReactNode[] {
  const lines = src.replace(/\r\n?/g, "\n").trimEnd().replace(/^(?:[ \t]*\n)+/, "").split("\n");
  if (!src.trim()) return [];
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  let sub: string[] = [];
  /** Whether the lines being collected are centered. */
  let centered = false;
  const cls = (name?: string) => [name, centered && "md-center"].filter(Boolean).join(" ") || undefined;

  const pushLines = (ls: string[], className?: string) => {
    const k = `p${blocks.length}`;
    blocks.push(
      <p key={k} className={cls(className)}>
        {ls.flatMap((l, i) => (i ? [<br key={`${k}-br${i}`} />, ...inline(l, `${k}-${i}`, opts)] : inline(l, `${k}-${i}`, opts)))}
      </p>,
    );
  };
  const flushPara = () => {
    if (para.length) pushLines(para);
    para = [];
  };
  const flushSub = () => {
    if (sub.length) pushLines(sub, "md-sub");
    sub = [];
  };
  const flushList = () => {
    if (!list.length) return;
    blocks.push(renderList(listTree(list), `ul${blocks.length}`, opts, 0, centered));
    list = [];
  };

  for (const raw of lines) {
    const line = raw.replace(CENTER_RE, "$1");
    if (CENTER_RE.test(raw) !== centered) {
      flushPara();
      flushList();
      flushSub();
      centered = !centered;
    }
    const heading = HEADING_RE.exec(line);
    if (SUBTEXT_RE.test(line)) {
      flushPara();
      flushList();
      sub.push(line.replace(SUBTEXT_RE, ""));
      continue;
    }
    flushSub();
    if (RULE_RE.test(line)) {
      flushPara();
      flushList();
      blocks.push(<hr key={`hr${blocks.length}`} className="md-rule" />);
    } else if (BULLET_RE.test(line)) {
      flushPara();
      list.push(line);
    } else if (heading) {
      flushPara();
      flushList();
      const k = `h${blocks.length}`;
      blocks.push(
        <h3 key={k} className={cls(`md-h${heading[1].length}`)}>
          {inline(line.slice(heading[0].length), k, opts)}
        </h3>,
      );
    } else if (!line.trim()) {
      flushPara();
      flushList();
      blocks.push(<div key={`gap${blocks.length}`} className="md-gap" aria-hidden="true" />);
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  flushSub();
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

/** Turn the selection into a link: [selection](target). */
export function linkSelection(text: string, start: number, end: number, target: string, placeholder: string): Edit {
  const label = text.slice(start, end) || placeholder;
  const md = `[${label}](${target})`;
  return { text: text.slice(0, start) + md + text.slice(end), start: start + 1, end: start + 1 + label.length };
}

/** Start and end of the full lines touched by a selection. */
function lineSpan(text: string, start: number, end: number) {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const nl = text.indexOf("\n", end > start && text[end - 1] === "\n" ? end - 1 : end);
  return { lineStart, lineEnd: nl < 0 ? text.length : nl };
}

/** Add a line prefix (e.g. "- " for a dot list) to every selected line, or remove it if all of them already have it. Indentation and centering are kept. */
export function prefixLines(text: string, start: number, end: number, prefix: string, test: RegExp): Edit {
  const { lineStart, lineEnd } = lineSpan(text, start, end);
  const lines = text.slice(lineStart, lineEnd).split("\n");
  const parts = lines.map((l) => {
    const head = (CENTER_RE.exec(l) ?? /^[ \t]*/.exec(l))![0];
    return { head, rest: l.slice(head.length) };
  });
  const allHave = parts.every((p) => test.test(p.rest));
  const next = parts
    .map(({ head, rest }) => {
      const bare = rest.replace(test, "").replace(/^[ \t]*/, "");
      return allHave ? head + bare : head + prefix + bare;
    })
    .join("\n");
  const out = text.slice(0, lineStart) + next + text.slice(lineEnd);
  return { text: out, start: lineStart, end: lineStart + next.length };
}

/** Center every selected line, or undo it if all of them already are. Blank and horizontal lines in between are left alone. */
export function centerLines(text: string, start: number, end: number): Edit {
  const { lineStart, lineEnd } = lineSpan(text, start, end);
  const lines = text.slice(lineStart, lineEnd).split("\n");
  const skip = (l: string) => lines.length > 1 && (!l.trim() || RULE_RE.test(l));
  const undo = lines.every((l) => skip(l) || CENTER_RE.test(l));
  const next = lines.map((l) => (skip(l) || (!undo && CENTER_RE.test(l)) ? l : undo ? l.replace(CENTER_RE, "$1") : l.replace(/^[ \t]*/, "$&:: "))).join("\n");
  const stop = lineStart + next.length;
  // Without a selection the cursor goes to the end of the line, ready to type.
  return { text: text.slice(0, lineStart) + next + text.slice(lineEnd), start: start === end ? stop : lineStart, end: stop };
}

/**
 * Put a horizontal line above and below the selected lines, or remove both if they are already there.
 * A line that is already on one side is reused. On an empty line it inserts a single horizontal line.
 */
export function surroundLines(text: string, start: number, end: number): Edit {
  const { lineStart, lineEnd } = lineSpan(text, start, end);
  const before = lineStart ? text.slice(0, lineStart - 1).split("\n") : [];
  const after = lineEnd < text.length ? text.slice(lineEnd + 1).split("\n") : [];
  let picked = text.slice(lineStart, lineEnd).split("\n");
  const build = (selected: string[]): Edit => {
    const at = before.reduce((n, l) => n + l.length + 1, 0);
    return { text: [...before, ...selected, ...after].join("\n"), start: at, end: at + selected.join("\n").length };
  };

  if (picked.every((l) => !l.trim())) {
    before.push("---");
    return build([""]);
  }
  // The lines themselves may be part of the selection: treat them as the ones around it.
  if (picked.length > 2 && RULE_RE.test(picked[0]) && RULE_RE.test(picked[picked.length - 1])) {
    before.push(picked[0]);
    after.unshift(picked[picked.length - 1]);
    picked = picked.slice(1, -1);
  }
  const above = before.length > 0 && RULE_RE.test(before[before.length - 1]);
  const below = after.length > 0 && RULE_RE.test(after[0]);
  if (above && below) {
    before.pop();
    after.shift();
  } else {
    if (!above) before.push("---");
    if (!below) after.unshift("---");
  }
  return build(picked);
}

/** Indent (or outdent) every selected line by two spaces, to nest dot lists. */
export function indentLines(text: string, start: number, end: number, outdent = false): Edit {
  const { lineStart, lineEnd } = lineSpan(text, start, end);
  const lines = text.slice(lineStart, lineEnd).split("\n");
  const next = lines.map((l) => (outdent ? l.replace(/^( {1,2}|\t)/, "") : `  ${l}`)).join("\n");
  const shift = next.length - (lineEnd - lineStart);
  const out = text.slice(0, lineStart) + next + text.slice(lineEnd);
  if (start === end) {
    const firstShift = (next.split("\n")[0]?.length ?? 0) - (lines[0]?.length ?? 0);
    const pos = Math.max(lineStart, start + firstShift);
    return { text: out, start: pos, end: pos };
  }
  return { text: out, start: lineStart, end: lineEnd + shift };
}

/** Image ids referenced by [text](img:<id>) links. */
export const imageLinks = (text: string) => [...text.matchAll(/\]\(img:([\w-]+)\)/g)].map((m) => m[1]);

/** A line without its centering mark. */
export const uncentered = (line: string) => line.replace(CENTER_RE, "$1");

export const BULLET_PREFIX = BULLET_RE;
export const HEADING_PREFIX = HEADING_RE;
export const SUBTEXT_PREFIX = SUBTEXT_RE;
