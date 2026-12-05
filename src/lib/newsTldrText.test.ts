import { describe, expect, it } from "vitest";
import { tldrToText, textToTldr } from "./newsTldrText";

describe("news TL;DR text form", () => {
  it("round-trips", () => {
    const t = { sections: [{ heading: "A", points: ["one", "two"] }, { heading: "B", points: ["three"] }] };
    expect(textToTldr(tldrToText(t))).toEqual(t);
  });

  it("handles loose text", () => {
    expect(textToTldr("intro\n## Head\n- first\n  wrapped\n\n* second\n## Empty\n")).toEqual({
      sections: [
        { heading: "TL;DR", points: ["intro"] },
        { heading: "Head", points: ["first wrapped", "second"] },
      ],
    });
  });
});
