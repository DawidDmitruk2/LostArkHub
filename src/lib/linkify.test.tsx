import { describe, expect, it } from "vitest";
import { findNamedLinks, noteSegments } from "./linkify";

describe("findNamedLinks", () => {
  it("uses Discord-style [label](url) text and shortens bare URLs, in order", () => {
    const text = "see https://www.maxroll.gg/lost-ark and [My build](https://lostark.bible/x) twice [My build](https://lostark.bible/x)";
    expect(findNamedLinks(text)).toEqual([
      { label: "maxroll.gg/lost-ark", url: "https://www.maxroll.gg/lost-ark" },
      { label: "My build", url: "https://lostark.bible/x" },
    ]);
  });
});

describe("noteSegments", () => {
  it("splits notes into text and links, keeping each piece's position", () => {
    const text = "Build: [My build](https://lostark.bible/x)\nsee https://maxroll.gg";
    expect(noteSegments(text)).toEqual([
      { at: 0, text: "Build: " },
      { at: 7, text: "[My build](https://lostark.bible/x)", label: "My build", url: "https://lostark.bible/x" },
      { at: 42, text: "\nsee " },
      { at: 47, text: "https://maxroll.gg", label: "https://maxroll.gg", url: "https://maxroll.gg" },
    ]);
    expect(noteSegments(text).map((s) => s.text).join("")).toBe(text);
  });
});
