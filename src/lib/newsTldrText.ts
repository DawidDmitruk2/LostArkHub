import type { NewsTldr } from "../data/newsTldr";

/**
 * Plain-text form of a news TL;DR, for editing:
 *   ## Heading
 *   - point
 *   - point
 */
export function tldrToText(t: NewsTldr): string {
  return t.sections.map((s) => [`## ${s.heading}`, ...s.points.map((p) => `- ${p}`)].join("\n")).join("\n\n");
}

/** Parses the text form back. Lines before the first heading go under "TL;DR"; a line without "- " continues the point above it. */
export function textToTldr(text: string): NewsTldr {
  const sections: NewsTldr["sections"] = [];
  let cur: NewsTldr["sections"][number] | null = null;
  let continuing = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      continuing = false;
      continue;
    }
    const heading = /^#{1,6}\s*(.*)$/.exec(line);
    if (heading) {
      cur = { heading: heading[1].trim(), points: [] };
      sections.push(cur);
      continuing = false;
      continue;
    }
    if (!cur) sections.push((cur = { heading: "TL;DR", points: [] }));
    const bullet = /^[-*•]\s*(.*)$/.exec(line);
    if (bullet) {
      cur.points.push(bullet[1].trim());
      continuing = true;
    } else if (continuing && cur.points.length) {
      cur.points[cur.points.length - 1] += ` ${line}`;
    } else {
      cur.points.push(line);
      continuing = true;
    }
  }
  return { sections: sections.filter((s) => s.points.some(Boolean)) };
}
