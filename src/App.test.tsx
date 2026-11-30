import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import App from "./App";
import { CLASSES } from "./data/classes";
import { RAIDS } from "./data/raids";

describe("App", () => {
  const html = renderToString(<App />);

  it("renders all three sections", () => {
    for (const id of ["timers", "raids", "builds"]) expect(html).toContain(`id="${id}"`);
  });

  it("renders every raid and class", () => {
    for (const r of RAIDS) expect(html).toContain(r.name.replace(/&/g, "&amp;"));
    for (const c of CLASSES) expect(html).toContain(c.name);
  });
});

describe("data", () => {
  it("has unique raid ids and sane item levels", () => {
    expect(new Set(RAIDS.map((r) => r.id)).size).toBe(RAIDS.length);
    for (const r of RAIDS) {
      expect(r.gates.length).toBeGreaterThan(0);
      if (r.ilvl.hard) expect(r.ilvl.hard).toBeGreaterThan(r.ilvl.normal);
    }
  });
});
