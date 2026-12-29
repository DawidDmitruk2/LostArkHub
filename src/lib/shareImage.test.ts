import { describe, expect, it } from "vitest";
import { imageLayout } from "./shareImage";

describe("picture of raid groups", () => {
  it("has room for every group, and stays the usual size for up to four", () => {
    for (let n = 1; n <= 4; n++) expect(imageLayout(n)).toMatchObject({ cols: n, rows: 1, height: 675 });
    for (let n = 5; n <= 30; n++) {
      const l = imageLayout(n);
      expect(l.cols * l.rows).toBeGreaterThanOrEqual(n);
      expect(l.height).toBeGreaterThan(l.rows * l.cardH);
    }
  });
});
