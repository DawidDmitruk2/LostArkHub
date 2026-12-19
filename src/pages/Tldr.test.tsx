import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NoteDates } from "./Tldr";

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
