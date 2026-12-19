import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BULLET_PREFIX, imageLinks, indentLines, linkSelection, prefixLines, renderMarkdown, SUBTEXT_PREFIX, wrapSelection } from "./markdown";

const html = (s: string, onImage?: (id: string) => void) => renderToStaticMarkup(<>{renderMarkdown(s, { onImage })}</>);

describe("note formatting", () => {
  it("renders headings, dot lists, bold, italic and links", () => {
    expect(html("## Gold\n- **Serca** first\n• *then* https://maxroll.gg/x\n\nDone.\nBye")).toBe(
      '<h3 class="md-h2">Gold</h3><ul class="bullets"><li><strong>Serca</strong> first</li><li><em>then</em> ' +
        '<a href="https://maxroll.gg/x" target="_blank" rel="noopener noreferrer nofollow">https://maxroll.gg/x</a></li></ul>' +
        "<p>Done.<br/>Bye</p>",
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
