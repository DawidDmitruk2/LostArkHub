import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BULLET_PREFIX, prefixLines, renderMarkdown, wrapSelection } from "./markdown";

const html = (s: string) => renderToStaticMarkup(<>{renderMarkdown(s)}</>);

describe("note formatting", () => {
  it("renders headings, dot lists, bold, italic and links", () => {
    expect(html("## Gold\n- **Serca** first\n• *then* https://maxroll.gg/x\n\nDone.\nBye")).toBe(
      '<h3>Gold</h3><ul class="bullets"><li><strong>Serca</strong> first</li><li><em>then</em> ' +
        '<a href="https://maxroll.gg/x" target="_blank" rel="noopener noreferrer nofollow">https://maxroll.gg/x</a></li></ul>' +
        "<p>Done.<br/>Bye</p>",
    );
  });

  it("renders bigger text", () => {
    expect(html("a ++big **bold**++ b")).toBe('<p>a <span class="md-big">big <strong>bold</strong></span> b</p>');
    expect(wrapSelection("make big", 5, 8, "++", "x").text).toBe("make ++big++");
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
});
