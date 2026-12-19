import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BULLET_PREFIX, centerLines, HEADING_PREFIX, imageLinks, indentLines, linkSelection, prefixLines, renderMarkdown, SUBTEXT_PREFIX, surroundLines, wrapSelection } from "./markdown";

const html = (s: string, onImage?: (id: string) => void) => renderToStaticMarkup(<>{renderMarkdown(s, { onImage })}</>);

const GAP = '<div class="md-gap" aria-hidden="true"></div>';

describe("note formatting", () => {
  it("renders headings, dot lists, bold, italic and links", () => {
    expect(html("## Gold\n- **Serca** first\n• *then* https://maxroll.gg/x\n\nDone.\nBye")).toBe(
      '<h3 class="md-h2">Gold</h3><ul class="bullets"><li><strong>Serca</strong> first</li><li><em>then</em> ' +
        '<a href="https://maxroll.gg/x" target="_blank" rel="noopener noreferrer nofollow">https://maxroll.gg/x</a></li></ul>' +
        `${GAP}<p>Done.<br/>Bye</p>`,
    );
  });

  it("renders bigger text", () => {
    expect(html("a ++big **bold**++ b")).toBe('<p>a <span class="md-big">big <strong>bold</strong></span> b</p>');
    expect(wrapSelection("make big", 5, 8, "++", "x").text).toBe("make ++big++");
  });

  it("sizes headings by the number of #", () => {
    expect(html("# A\n## B\n### C")).toBe('<h3 class="md-h1">A</h3><h3 class="md-h2">B</h3><h3 class="md-h3">C</h3>');
  });

  it("renders -# lines as subtext, like Discord", () => {
    expect(html("Text\n-# small **one**\n-# two\n- dot")).toBe(
      '<p>Text</p><p class="md-sub">small <strong>one</strong><br/>two</p><ul class="bullets"><li>dot</li></ul>',
    );
    expect(html("-#tag")).toBe("<p>-#tag</p>");
    expect(prefixLines("one", 0, 3, "-# ", SUBTEXT_PREFIX).text).toBe("-# one");
    expect(prefixLines("-# one", 0, 6, "-# ", SUBTEXT_PREFIX).text).toBe("one");
  });

  it("renders a line of dashes as a horizontal line", () => {
    expect(html("- a\n---\n## QnA\n------------\ntext")).toBe(
      '<ul class="bullets"><li>a</li></ul><hr class="md-rule"/><h3 class="md-h2">QnA</h3><hr class="md-rule"/><p>text</p>',
    );
    expect(html("--")).toBe("<p>--</p>");
    expect(html("--- a")).toBe("<p>--- a</p>");
  });

  it("keeps blank lines and spaces as typed", () => {
    expect(html("a\n\n\nb   c")).toBe(`<p>a</p>${GAP}${GAP}<p>b   c</p>`);
    expect(html("- a\n\n# B")).toBe(`<ul class="bullets"><li>a</li></ul>${GAP}<h3 class="md-h1">B</h3>`);
    expect(html("\n \n  a\n\n")).toBe("<p>  a</p>");
    expect(html(" \n")).toBe("");
  });

  it("centers lines that start with ::", () => {
    expect(html(":: ## QnA\n:: a\n:: b\nc\n:: -# s\n:: - x\n  :: - y")).toBe(
      '<h3 class="md-h2 md-center">QnA</h3><p class="md-center">a<br/>b</p><p>c</p><p class="md-sub md-center">s</p>' +
        '<ul class="bullets md-center"><li>x<ul class="bullets bullets--nested"><li>y</li></ul></li></ul>',
    );
    expect(html("a :: b\n::c")).toBe("<p>a :: b<br/>::c</p>");
  });

  it("toggles centering and keeps it when other formats are toggled", () => {
    const on = centerLines("## A\n\n---\n  - b", 0, 16);
    expect(on.text).toBe(":: ## A\n\n---\n  :: - b");
    expect(centerLines(on.text, on.start, on.end).text).toBe("## A\n\n---\n  - b");
    expect(centerLines(":: a\nb", 0, 6).text).toBe(":: a\n:: b");
    expect(centerLines("", 0, 0)).toEqual({ text: ":: ", start: 3, end: 3 });
    expect(prefixLines(":: A", 0, 4, "## ", HEADING_PREFIX).text).toBe(":: ## A");
    expect(prefixLines(":: ## A", 0, 7, "## ", HEADING_PREFIX).text).toBe(":: A");
  });

  it("puts horizontal lines around the selected lines and removes them again", () => {
    const on = surroundLines("a\n## QnA\nb", 4, 6);
    expect(on).toEqual({ text: "a\n---\n## QnA\n---\nb", start: 6, end: 12 });
    expect(surroundLines(on.text, on.start, on.end)).toEqual({ text: "a\n## QnA\nb", start: 2, end: 8 });
    // Also with the lines themselves selected.
    expect(surroundLines(on.text, 2, 16).text).toBe("a\n## QnA\nb");
    // Works on the first and last line, and reuses a line that is already there.
    expect(surroundLines("x", 0, 1).text).toBe("---\nx\n---");
    expect(surroundLines("---\nx", 4, 5).text).toBe("---\nx\n---");
    // An empty line gets a single one, with the cursor below it.
    expect(surroundLines("a\n", 2, 2)).toEqual({ text: "a\n---\n", start: 6, end: 6 });
    expect(surroundLines("", 0, 0)).toEqual({ text: "---\n", start: 4, end: 4 });
  });

  it("never renders raw HTML", () => {
    expect(html("<img src=x onerror=alert(1)>")).toBe("<p>&lt;img src=x onerror=alert(1)&gt;</p>");
  });

  it("wraps and unwraps the selection", () => {
    expect(wrapSelection("make this bold", 5, 9, "**", "x")).toEqual({ text: "make **this** bold", start: 7, end: 11 });
    expect(wrapSelection("make **this** bold", 7, 11, "**", "x")).toEqual({ text: "make this bold", start: 5, end: 9 });
    expect(wrapSelection("ab", 1, 1, "*", "italic")).toEqual({ text: "a*italic*b", start: 2, end: 8 });
  });

  it("toggles dots on every selected line", () => {
    const on = prefixLines("one\ntwo\nthree", 1, 6, "- ", BULLET_PREFIX);
    expect(on.text).toBe("- one\n- two\nthree");
    expect(prefixLines(on.text, 0, 11, "- ", BULLET_PREFIX).text).toBe("one\ntwo\nthree");
  });

  it("nests dot lines indented by two spaces, like Discord", () => {
    expect(html("- list\n  - point in that list\n    - deeper\n- next")).toBe(
      '<ul class="bullets"><li>list<ul class="bullets bullets--nested"><li>point in that list' +
        '<ul class="bullets bullets--nested"><li>deeper</li></ul></li></ul></li><li>next</li></ul>',
    );
    // Over-indenting only nests one level deeper than the line above.
    expect(html("- a\n      - b")).toBe('<ul class="bullets"><li>a<ul class="bullets bullets--nested"><li>b</li></ul></li></ul>');
  });

  it("indents and outdents lines, keeping indentation when toggling dots", () => {
    expect(indentLines("- a\n- b", 4, 4)).toEqual({ text: "- a\n  - b", start: 6, end: 6 });
    expect(indentLines("- a\n  - b", 6, 6, true).text).toBe("- a\n- b");
    expect(prefixLines("  - b", 0, 0, "- ", BULLET_PREFIX).text).toBe("  b");
  });

  it("renders links and image links", () => {
    expect(html("[Maxroll](https://maxroll.gg)")).toBe('<p><a href="https://maxroll.gg" target="_blank" rel="noopener noreferrer nofollow">Maxroll</a></p>');
    expect(html("see [the map](img:abc123)", () => {})).toContain('class="md-imglink"');
    expect(html("see [the map](img:abc123)")).toBe("<p>see <span>the map</span></p>");
    expect(html("[x](javascript:alert(1))")).not.toContain("href");
    expect(imageLinks("[a](img:one) and [b](img:two)")).toEqual(["one", "two"]);
    expect(linkSelection("look here", 5, 9, "img:abc", "image")).toEqual({ text: "look [here](img:abc)", start: 6, end: 10 });
  });
});
