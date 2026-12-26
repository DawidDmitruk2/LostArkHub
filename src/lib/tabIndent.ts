export interface TabEdit {
  /** The range of the text to replace, and what goes there. */
  from: number;
  to: number;
  insert: string;
  /** The selection afterwards. */
  start: number;
  end: number;
}

/** What Tab (or Shift+Tab, `out`) does to a text with this selection; null when there is nothing to change. */
export function tabEdit(text: string, start: number, end: number, out: boolean): TabEdit | null {
  const picked = text.slice(start, end);
  if (!out && !picked.includes("\n")) return { from: start, to: end, insert: "\t", start: start + 1, end: start + 1 };

  // Whole lines; a selection ending right after a line break doesn't include the next line.
  const from = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
  const last = picked.endsWith("\n") ? end - 1 : end;
  const next = text.indexOf("\n", last);
  const to = next === -1 ? text.length : next;
  const lines = text.slice(from, to).split("\n");
  const changed = lines.map((l) => (out ? l.replace(/^(?:\t| {1,4})/, "") : l && `\t${l}`));
  const insert = changed.join("\n");
  if (insert === text.slice(from, to)) return null;

  const first = changed[0].length - lines[0].length;
  const total = insert.length - (to - from);
  const newStart = Math.max(from, start + first);
  return { from, to, insert, start: newStart, end: Math.max(newStart, end + total) };
}
