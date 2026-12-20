import { describe, expect, it } from "vitest";
import { MAX_TLDR_BYTES, tldrBytes, tldrSpaceWarning } from "./tldrLimit";

describe("TL;DR space", () => {
  it("measures the save request, counting UTF-8 bytes", () => {
    expect(tldrBytes([])).toBe('{"notes":[]}'.length);
    expect(tldrBytes([{ body: "é" }]) - tldrBytes([{ body: "e" }])).toBe(1);
  });

  it("warns from 85% and says when it no longer fits", () => {
    expect(tldrSpaceWarning(Math.floor(MAX_TLDR_BYTES * 0.84))).toBeNull();
    expect(tldrSpaceWarning(Math.ceil(MAX_TLDR_BYTES * 0.85))).toEqual({ level: "warn", text: "TL;DR notes are 85% full (436 of 512 KB). Delete old notes to make room." });
    expect(tldrSpaceWarning(MAX_TLDR_BYTES)?.level).toBe("warn");
    expect(tldrSpaceWarning(MAX_TLDR_BYTES + 3000)).toEqual({ level: "full", text: "Too much text to publish (515 of 512 KB). Shorten this note or delete old notes to free 3 KB." });
  });
});
