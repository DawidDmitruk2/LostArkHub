import { describe, expect, it } from "vitest";
import { tabEdit } from "./tabIndent";

function press(text: string, start: number, end = start, out = false) {
  const e = tabEdit(text, start, end, out);
  return e && [text.slice(0, e.from) + e.insert + text.slice(e.to), e.start, e.end];
}

describe("tabEdit", () => {
  it("inserts a tab at the caret or over a selection within a line", () => {
    expect(press("ab", 1)).toEqual(["a\tb", 2, 2]);
    expect(press("abc", 1, 2)).toEqual(["a\tc", 2, 2]);
    expect(press("", 0)).toEqual(["\t", 1, 1]);
  });

  it("indents every selected line, skipping blank ones", () => {
    expect(press("a\n\nb\nc", 0, 4)).toEqual(["\ta\n\n\tb\nc", 1, 6]);
    expect(press("a\nb", 0, 2)).toEqual(["\ta\nb", 1, 3]);
  });

  it("un-indents tabs or up to four spaces", () => {
    expect(press("\ta\n    b\n  c", 0, 12, true)).toEqual(["a\nb\nc", 0, 5]);
    expect(press("x\n\tab", 4, 4, true)).toEqual(["x\nab", 3, 3]);
    expect(press("x\n\t", 2, 2, true)).toEqual(["x\n", 2, 2]);
    expect(press("ab", 1, 1, true)).toBeNull();
  });
});
