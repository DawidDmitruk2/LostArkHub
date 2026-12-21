import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NoteDates, noteSlots, pastHalfway } from "./Tldr";

const text = (note: { publishedAt?: string; updatedAt: string }) => renderToStaticMarkup(<NoteDates note={note} />).replace(/<[^>]+>/g, "");
const A = "2026-12-04T12:00:00.000Z";
const B = "2026-12-19T12:00:00.000Z";

describe("TL;DR note dates", () => {
  it("shows the edited date only after an edit", () => {
    expect(text({ publishedAt: A, updatedAt: A })).toMatch(/^Published [^·]*2026$/);
    expect(text({ publishedAt: A, updatedAt: B })).toMatch(/^Published .*2026 · Edited .*2026$/);
  });

  it("falls back to the only date an older note has", () => {
    expect(text({ updatedAt: A })).toMatch(/^Published [^·]*2026$/);
    expect(text({ updatedAt: "" })).toBe("");
  });
});

describe("TL;DR note switcher", () => {
  const notes = [{ id: "new" }, { id: "mid" }, { id: "old" }];
  const ids = (s: ReturnType<typeof noteSlots<{ id: string }>>) => [s.prev?.id, s.current?.id, s.next?.id];

  it("starts at the newest note; previous is older, next is newer", () => {
    expect(ids(noteSlots(notes, null))).toEqual(["mid", "new", undefined]);
    expect(ids(noteSlots(notes, "mid"))).toEqual(["old", "mid", "new"]);
    expect(ids(noteSlots(notes, "old"))).toEqual([undefined, "old", "mid"]);
  });

  it("falls back to the newest note for an unknown id, and handles no notes", () => {
    expect(noteSlots(notes, "gone").current?.id).toBe("new");
    expect(noteSlots([], null).current).toBeUndefined();
  });
});

describe("TL;DR back to top", () => {
  it("shows only past the middle of the scrollable height", () => {
    // 3000px page in a 1000px window: 2000px to scroll, middle at 1000.
    expect(pastHalfway(0, 3000, 1000)).toBe(false);
    expect(pastHalfway(1000, 3000, 1000)).toBe(false);
    expect(pastHalfway(1001, 3000, 1000)).toBe(true);
  });

  it("never shows on a page too short to scroll", () => {
    expect(pastHalfway(0, 800, 1000)).toBe(false);
    expect(pastHalfway(0, 1000, 1000)).toBe(false);
  });
});
