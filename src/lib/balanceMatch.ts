/**
 * Tells whether global release notes contain a Korean balance patch, by comparing Maxroll's write-up of the patch with
 * the notes change by change. Names are translated differently in places, so a share of the changes is expected to miss.
 */

/** A patch counts as included when at least this share of its changes is in the notes (real matches so far: 0.88 and up). */
export const MATCH_SHARE = 0.65;
/** Fewer changes than this are too little to compare. */
const MIN_CHANGES = 8;

/** Words that appear in most changes and so say nothing about which skill or effect it is. */
const COMMON = new Set(
  "damage foes skill skills rate crit increased decreased duration cooldown general pve all the and for with from after before ark passive grid enlightenment evolution leap order sun moon star core cost base max attack attacks hit note".split(" "),
);

const words = (s: string) => new Set((s.toLowerCase().match(/[a-z][a-z'’-]{2,}/g) ?? []).filter((w) => !COMMON.has(w)));
const numbers = (s: string) => new Set((s.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n))));

interface Entry {
  words: Set<string>;
  numbers: Set<string>;
}

/** Maxroll's changes: the new numbers, with the words of the line and of the skill or effect it is listed under. */
function patchChanges(text: string): Entry[] {
  const end = text.indexOf("\n## Credits");
  const out: Entry[] = [];
  let name = "";
  for (const line of (end < 0 ? text : text.slice(0, end)).split("\n")) {
    if (!line.trim()) continue;
    if (!line.startsWith("- ")) {
      name = line.startsWith("#") ? "" : line;
      continue;
    }
    // "+7/14% → +10/17%": only the value after the arrow is new.
    const after = [...line.matchAll(/→\s*([^→,]*)/g)].map((m) => m[1]).join(" ");
    const nums = numbers(after || line);
    const about = words(name || line);
    if (nums.size && about.size) out.push({ words: about, numbers: nums });
  }
  return out;
}

/** The notes' entries: each title line or list item with the "Before / After" lines under it. */
function noteEntries(text: string): Entry[] {
  const blocks: string[] = [];
  let title = "";
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    if (!line.startsWith("- ")) title = line;
    else if (!/^- Before:/i.test(line)) blocks.push(`${title.startsWith("#") ? "" : title} ${line}`);
  }
  return blocks.map((b) => ({ words: words(b), numbers: numbers(b) }));
}

/** Share (0..1) of the Korean patch's changes found in the release notes; 0 when the patch has too few to tell. */
export function patchShare(patchText: string, notesText: string): number {
  const changes = patchChanges(patchText);
  if (changes.length < MIN_CHANGES) return 0;
  const entries = noteEntries(notesText);
  const found = changes.filter((c) =>
    entries.some((e) => {
      const same = [...c.words].filter((w) => e.words.has(w)).length;
      return same * 2 >= c.words.size && [...c.numbers].every((n) => e.numbers.has(n));
    }),
  );
  return found.length / changes.length;
}
