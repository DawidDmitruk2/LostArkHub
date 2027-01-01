import { existsSync } from "node:fs";
import { OLD_RAIDS } from "./data/oldRaids";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// renderToString can't wait for lazy pages, so the tests render the real pages directly.
vi.mock("./pages/lazy", async () => {
  const [b, f, g, gu, l, n, no, p, r, s, t, r1, inf, ref, cx, ar] = await Promise.all([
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
    import("./pages/Part1Raids"),
    import("./pages/InfusionSim"),
    import("./pages/RefiningSim"),
    import("./pages/Codex"),
    import("./pages/Armory"),
  ]);
  return {
    Armory: ar.Armory, Builds: b.Builds, Friends: f.Friends, Groups: g.Groups, Guides: gu.Guides, Privacy: l.Privacy, Terms: l.Terms,
    News: n.News, Notepad: no.Notepad, Planner: p.Planner, Raids: r.Raids, Shared: s.Shared, Transfer: t.Transfer,
    Part1Raids: r1.Part1Raids, Part1Guides: gu.Part1Guides, InfusionSim: inf.InfusionSim, RefiningSim: ref.RefiningSim, Codex: cx.Codex, preloadPages: () => {},
  };
});
import App from "./App";
import { AuthProvider } from "./lib/auth";
import { CLASSES, buildUrl } from "./data/classes";
import { GUIDE_SECTIONS, guideUrl } from "./data/guides";
import { isNewPlayerLink, PART2_GUIDES } from "./data/part2Guides";
import { CODEX } from "./data/codex";
import { TRACER_VIDEOS } from "./data/tracer";
import { PART2_RAIDS, guaranteedDrops, tiersFor } from "./data/part2Raids";
import { RAID_GUIDES } from "./data/raids";
import { Part1Guides } from "./pages/Guides";
import { Part1Raids } from "./pages/Part1Raids";
import { normalize } from "./lib/router";

const render = (path: string) =>
  renderToString(
    <AuthProvider>
      <App initialPath={path} />
    </AuthProvider>,
  );

/** The owner-only Part 1 raid page, without the sign-in check. */
const renderPart1Raid = (slug?: string) =>
  renderToString(
    <AuthProvider>
      <Part1Raids slug={slug} />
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
    for (const label of ["Home", "Planner", "Raids", "Guides", "Codex", "News"]) expect(html).toContain(`>${label}</a>`);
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

  it("hides the Part 1 pages from visitors", () => {
    expect(render("/")).not.toContain('href="/old/');
    for (const path of ["/old/raids", "/old/raids/serca", "/old/guides"]) expect(render(path)).not.toMatch(/Raid guides|Lost Ark Nexus<\/a>\s*\./);
  });

  it("raids show requirements, gold, drops and guides for the Party difficulties", () => {
    const html = render("/raids");
    for (const r of PART2_RAIDS) {
      expect(html).toContain(`src="/raids/${r.slug}.webp"`);
      for (const d of guaranteedDrops(r)) expect(html).toContain(d.name);
      for (const t of tiersFor(r, "party")) for (const v of [t.combatPower.toLocaleString("en-US"), (t.gold[0] + t.gold[1]).toLocaleString("en-US")]) expect(html).toContain(String(v));
    }
    expect(html).not.toContain("Item level");
    expect(html.match(/>Maxroll</g)).toHaveLength(6);
    // Party first; Normal keeps its row, dimmed. The whole pill is one switch.
    expect(html.match(/<tr class="p2off">/g)).toHaveLength(PART2_RAIDS.length);
    expect(html.match(/>Solo only</g)).toHaveLength(PART2_RAIDS.length);
    expect(html.match(/role="switch" aria-checked="true"/g)).toHaveLength(PART2_RAIDS.length);
    expect(html).toContain("In development: flex raids.");
    expect(html).toContain("Ancient +10%");
    for (const n of [3, 6, 10]) expect(html).toContain(`/items/special-${n}.svg`);
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*><img[^>]*t4-gear/);
    expect(html.match(/>Min DPS sheet</g)).toHaveLength(3);
    expect(html).not.toContain("Top 3 Raids");
    // Older raids: folded away, newest first down to Valtan.
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*>Older raids/);
    expect(html).toMatch(/<h3>Kazeros<\/h3>.*<h3>Thaemine<\/h3>.*<h3>Valtan<\/h3>.*Valtan card/s);
    expect(html.match(/>Legendary Card</g)).toHaveLength(OLD_RAIDS.length);
    for (const r of OLD_RAIDS) for (const i of [r.slug, ...r.drops.flatMap((d) => d.icons)]) expect(existsSync(`public/raids/old/${i}.webp`), i).toBe(true);
    expect(html).toMatch(/Charnier<\/h2>.*Hard.*Master.*Nightmare.*Coming February 2027/s);
    expect(html.match(/>Memorizer/g)).toHaveLength(5);
  });

  it("guides list the Part 2 links and both simulators", () => {
    const html = render("/guides");
    // The new player tile comes first and opens a menu instead of a page.
    expect(PART2_GUIDES[0].links.map(isNewPlayerLink).indexOf(true)).toBe(0);
    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>.*?New &amp; returning players/);
    for (const s of PART2_GUIDES) for (const l of s.links.filter((l) => !isNewPlayerLink(l))) expect(html).toContain(`href="${l.url.replaceAll("&", "&amp;")}"`);
    for (const path of ["/guides/infusion", "/guides/refining"]) expect(html).toContain(`href="${path}"`);
    // Daily and Weekly are compact lists, not tiles.
    expect(html).toMatch(/todo--daily.*Adventurer&#x27;s Requests.*todo--weekly.*World Boss/s);
    // Search first, simulators last.
    expect(html.indexOf("Search guides")).toBeLessThan(html.indexOf("Start here"));
    expect(html.indexOf(">Simulators<")).toBeGreaterThan(html.indexOf(">Calculators<"));
    expect(render("/guides/infusion")).toContain("Magick Infusion sim</h1>");
    expect(render("/guides/refining")).toContain("Refining sim</h1>");
  });

  it("class builds live inside the Guides tab, with Tracer on top", () => {
    const html = render("/builds");
    expect(html).toMatch(/class="tab" aria-current="page">Guides</);
    expect(html).toMatch(/href="\/builds"[^>]*aria-current="page"/);
    for (const v of TRACER_VIDEOS) expect(html).toContain(`watch?v=${v.id}`);
    // Tracer's tile among the Gunners leads up to its own panel.
    expect(html).toContain('id="tracer"');
    expect(html.slice(html.indexOf("<h2>Gunner"))).toMatch(/href="#tracer"[^>]*>.*?Tracer/);
    expect(html).toMatch(/<h2>Gunner<\/h2>/);
  });

  it("the armory is in the menu, between Home and Planner", () => {
    const html = render("/armory");
    expect(html).toMatch(/>Home<\/a><a href="\/armory"[^>]*aria-current="page"[^>]*>Armory<\/a><a href="\/planner"/);
    expect(html).toContain("Import roster");
  });

  it("the codex lists every item with its sources", () => {
    const html = render("/codex");
    for (const i of CODEX) expect(html).toContain(`/items/${i.icon}.webp`);
    expect(html).toContain("Lumenter Fusion Material");
    // Long source lists are cut short behind an arrow button.
    expect(html).toMatch(/aria-expanded="false" aria-label="Source: all 8 for Life Destruction Stone"/);
    expect(html).toMatch(/href="https:\/\/lostark-part2-notes[^>]*>Destiny Growth Coin/);
  });

  it("every page has a feedback email in the footer", () => {
    for (const path of ["/", "/raids", "/privacy"]) expect(render(path)).toContain('href="mailto:maildawid.dev@gmail.com?subject=');
  });

  it("home counts down to Part 2", () => {
    vi.useFakeTimers({ now: Date.UTC(2027, 0, 1) });
    try {
      const html = render("/");
      expect(html).toContain("Lost Ark God&#x27;s Collide");
      expect(html).toContain("19d 00h 00m 00s");
      vi.setSystemTime(Date.UTC(2027, 0, 24));
      expect(render("/")).not.toContain("Lost Ark God&#x27;s Collide");
    } finally {
      vi.useRealTimers();
    }
  });

  it("Part 1 guides link to Lost Ark Nexus", () => {
    const html = renderToString(
      <AuthProvider>
        <Part1Guides />
      </AuthProvider>,
    );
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

  it("Part 1 raid guides show the gold for each difficulty under the item levels", () => {
    expect(renderPart1Raid("serca")).toMatch(/ilvls__gold[^>]*>.*54,000g/);
  });

  it("raid guides show minimum DPS per player for each gate and difficulty", () => {
    const html = renderPart1Raid("belgardin");
    for (const v of ["483M", "769M", "1.38B", "417M", "670M", "1.20B"]) expect(html).toContain(v);
    expect(html).toContain("Minimum DPS");
  });

  it("renders a raid guide per slug and defaults to the first", () => {
    for (const r of RAID_GUIDES) expect(renderPart1Raid(r.slug)).toContain(r.gates[0].boss);
    expect(renderPart1Raid()).toContain(`<h2>${RAID_GUIDES[0].name}</h2>`);
    expect(renderPart1Raid()).not.toContain(RAID_GUIDES[0].intro.slice(0, 30));
  });

  it("builds link every class to its guide", () => {
    const html = render("/builds");
    for (const c of CLASSES) expect(html).toContain(`href="${buildUrl(c)}"`);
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
