import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// renderToString can't wait for lazy pages, so the tests render the real pages directly.
vi.mock("./pages/lazy", async () => {
  const [b, f, g, gu, l, n, no, p, r, s, t] = await Promise.all([
    import("./pages/Builds"),
    import("./pages/Friends"),
    import("./pages/Groups"),
    import("./pages/Guides"),
    import("./pages/Legal"),
    import("./pages/News"),
    import("./pages/Notepad"),
    import("./pages/Planner"),
    import("./pages/Raids"),
    import("./pages/Shared"),
    import("./pages/Transfer"),
  ]);
  return {
    Builds: b.Builds, Friends: f.Friends, Groups: g.Groups, Guides: gu.Guides, Privacy: l.Privacy, Terms: l.Terms,
    News: n.News, Notepad: no.Notepad, Planner: p.Planner, Raids: r.Raids, Shared: s.Shared, Transfer: t.Transfer, preloadPages: () => {},
  };
});
import App from "./App";
import { AuthProvider } from "./lib/auth";
import { CLASSES, nexusUrl } from "./data/classes";
import { GUIDE_SECTIONS, guideUrl } from "./data/guides";
import { RAID_GUIDES } from "./data/raids";
import { normalize } from "./lib/router";

const render = (path: string) =>
  renderToString(
    <AuthProvider>
      <App initialPath={path} />
    </AuthProvider>,
  );

describe("routing", () => {
  it("normalizes paths", () => {
    expect(normalize("/")).toBe("/");
    expect(normalize("/Planner/")).toBe("/planner");
    expect(normalize("")).toBe("/");
  });

  it("shows the tabs on every page and marks the active one", () => {
    const html = render("/raids/serca");
    for (const label of ["Home", "Planner", "Raids", "Builds", "Guides", "News"]) expect(html).toContain(`>${label}</a>`);
    expect(html).toMatch(/aria-current="page"[^>]*>Raids</);
  });

  it("has an Extras menu with the group planner and notepad", () => {
    const html = render("/extras/notepad");
    expect(html).toMatch(/aria-current="page"[^>]*>Extras/);
    for (const path of ["/extras/groups", "/extras/notepad", "/extras/transfer"]) expect(html).toContain(`href="${path}"`);
    expect(html).not.toContain('href="/extras/tldr"');
    expect(html).toContain('aria-label="Notepad"');
    expect(render("/extras/groups")).toContain("New raid group");
  });

  it("transfer checklist starts with nothing ticked", () => {
    const html = render("/extras/transfer");
    expect(html).toContain("Transfer checklist</h1>");
    expect(html).toContain('src="/items/sand-of-trial.webp"');
    expect(html).not.toContain('checked=""');
  });

  it("guides link to Lost Ark Nexus", () => {
    const html = render("/guides");
    for (const s of GUIDE_SECTIONS) for (const l of s.links) expect(html).toContain(`href="${guideUrl(l.key)}"`);
  });

  it("news has official, Korea livestream, TL;DR and balance tabs", () => {
    expect(render("/news")).toMatch(/Korea livestreams<\/a><a href="\/news\/tldr"/);
    expect(render("/news/tldr")).toContain("Short notes of the latest news");
    expect(render("/extras/tldr")).toContain("Short notes of the latest news");
    for (const path of ["/news", "/news/korea-live", "/news/tldr", "/news/balance"]) {
      const html = render(path);
      expect(html).toContain('href="/news/korea-live"');
      expect(html).toMatch(new RegExp(`href="${path}"[^>]*aria-current="page"`));
    }
  });

  it("friends page asks you to sign in when signed out", () => {
    expect(render("/friends")).toContain("Sign in to add friends");
  });

  it("home shows only the reset timers", () => {
    const html = render("/");
    expect(html).toContain("Daily reset");
    expect(html).toContain("Weekly reset");
    expect(html).not.toContain("Gate 1");
  });

  it("planner starts empty with add and import options", () => {
    const html = render("/planner");
    expect(html).toContain("No characters yet");
    expect(html).toContain("Import roster");
  });

  it("raid guides show the gold for each difficulty under the item levels", () => {
    expect(render("/raids/serca")).toMatch(/ilvls__gold[^>]*>.*54,000g/);
  });

  it("raid guides show minimum DPS per player for each gate and difficulty", () => {
    const html = render("/raids/belgardin");
    for (const v of ["483M", "769M", "1.38B", "417M", "670M", "1.20B"]) expect(html).toContain(v);
    expect(html).toContain("Minimum DPS");
  });

  it("renders a raid guide per slug and defaults to the first", () => {
    for (const r of RAID_GUIDES) expect(render(`/raids/${r.slug}`)).toContain(r.gates[0].boss);
    expect(render("/raids")).toContain(`<h2>${RAID_GUIDES[0].name}</h2>`);
    expect(render("/raids")).not.toContain(RAID_GUIDES[0].intro.slice(0, 30));
  });

  it("builds link every class to Lost Ark Nexus, with no Reddit/YouTube links", () => {
    const html = render("/builds");
    for (const c of CLASSES) expect(html).toContain(`href="${nexusUrl(c)}"`);
    expect(html).not.toMatch(/reddit\.com|youtube\.com/);
  });

  it("news shows a loading message until the live fetch arrives", () => {
    const html = render("/news");
    expect(html).toContain("Loading news…");
    expect(html).not.toContain("playlostark.com/en-us/news/articles/");
  });

  it("shared raid group links open a read-only page", () => {
    const html = render("/share/0123456789ab");
    expect(html).toContain("Click a name to open that character on lostark.bible");
    expect(html).not.toContain("Page not found");
  });

  it("privacy and terms pages render and are linked from the footer", () => {
    const privacy = render("/privacy");
    expect(privacy).toContain("Privacy policy</h1>");
    expect(privacy).toContain('href="/terms"');
    expect(render("/terms")).toContain("Terms of use</h1>");
    expect(render("/")).toContain('href="/privacy"');
  });

  it("unknown paths show a not-found page", () => {
    expect(render("/nope")).toContain("Page not found");
  });
});

describe("data", () => {
  it("covers exactly Belgardin, Cathedral and Serca, each with hard + nightmare content", () => {
    expect(RAID_GUIDES.map((r) => r.slug).sort()).toEqual(["belgardin", "cathedral", "serca"]);
    for (const r of RAID_GUIDES) {
      expect(r.ilvl.nightmare).toBeGreaterThan(r.ilvl.hard);
      expect(r.nightmareGeneral.length).toBeGreaterThan(0);
      for (const g of r.gates) {
        expect(g.hard.length).toBeGreaterThan(0);
        expect(g.nightmare.length).toBeGreaterThan(0);
      }
    }
  });

  it("has unique Nexus slugs", () => {
    expect(new Set(CLASSES.map((c) => c.nexus)).size).toBe(CLASSES.length);
  });
});
