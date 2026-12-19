export interface ItemSegment {
  text: string;
  /** File name in public/items, without .webp. */
  icon?: string;
}

/** Splits "Use {gold|Gold} now" into plain text and item names with an icon. */
export function itemSegments(text: string): ItemSegment[] {
  const out: ItemSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(/\{([a-z0-9-]+)\|([^}]+)\}/g)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ icon: m[1], text: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
