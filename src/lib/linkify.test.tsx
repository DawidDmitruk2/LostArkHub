import { describe, expect, it } from "vitest";
import { findNamedLinks } from "./linkify";

describe("findNamedLinks", () => {
  it("uses Discord-style [label](url) text and shortens bare URLs, in order", () => {
    const text = "see https://www.maxroll.gg/lost-ark and [My build](https://lostark.bible/x) twice [My build](https://lostark.bible/x)";
    expect(findNamedLinks(text)).toEqual([
      { label: "maxroll.gg/lost-ark", url: "https://www.maxroll.gg/lost-ark" },
      { label: "My build", url: "https://lostark.bible/x" },
    ]);
  });
});
