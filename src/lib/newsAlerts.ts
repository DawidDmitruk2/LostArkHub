/**
 * Red "new" dots for the News tab and its sections.
 *
 * Every page load (from any page) checks each news section once. A section has news when its newest item differs from
 * the one this browser last saw. The top News tab's dot clears when the user opens any News page; a section's dot
 * clears when that section is opened. The first check in a browser only records what's there (no dots).
 */
import { useEffect, useSyncExternalStore } from "react";
import type { NewsPayload } from "./news";
import { load, save } from "./storage";

export const NEWS_SECTIONS = ["/news", "/news/korea-live", "/news/tldr", "/news/balance"] as const;
export type NewsSection = (typeof NEWS_SECTIONS)[number];

/**
 * Test switch: site admins (ADMIN_EMAILS) see every dot on each page load, cleared the normal way by visiting News.
 * Set to false to turn the test off.
 */
export const TEST_DOTS_FOR_ADMINS = false;

const TAB_SEEN_KEY = "lah.newsSeen";
const NAV_SEEN_KEY = "lah.newsSeen.nav";

type Keys = Partial<Record<NewsSection, string>>;

/** Newest-item key per section, from this page load's check. */
let latest: Keys = {};
/** Admin test: sections still showing a forced dot (tab) and whether the nav dot is forced, until visited. */
let forcedTabs = new Set<NewsSection>();
let forcedNav = false;
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

let officialNews: Promise<NewsPayload> | null = null;

/** The official news list, checked fresh (past the caches) once per page load; later calls reuse it or the cache. */
export function loadOfficialNews(signal?: AbortSignal): Promise<NewsPayload> {
  if (officialNews) return officialNews;
  const p = fetch("/api/news?fresh=1", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d: NewsPayload) => {
      if (!Array.isArray(d.items) || d.items.length === 0) throw new Error("empty");
      return d;
    });
  officialNews = p;
  p.catch(() => {
    if (officialNews === p) officialNews = null;
  });
  if (!signal) return p;
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    p.then(resolve, reject);
  });
}

const getJson = (path: string) => fetch(path, { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));

const CHECKS: Record<NewsSection, () => Promise<string | undefined>> = {
  "/news": () => loadOfficialNews().then((d) => d.items[0]?.url),
  "/news/korea-live": () => getJson("/api/streams").then((d) => d.items?.[0]?.id),
  "/news/tldr": () => getJson("/api/tldr").then((d) => d.updatedAt ?? undefined),
  "/news/balance": () => getJson("/api/balance").then((d) => d.items?.[0]?.url),
};

let started = false;

/** Runs the check once per page load. */
function startCheck() {
  if (started || typeof window === "undefined") return;
  started = true;
  for (const section of NEWS_SECTIONS) {
    CHECKS[section]()
      .then((key) => {
        if (!key) return;
        latest = { ...latest, [section]: key };
        // First time this browser sees the section: record it without a dot.
        for (const storeKey of [TAB_SEEN_KEY, NAV_SEEN_KEY]) {
          const seen = load<Keys>(storeKey, {});
          if (!seen[section]) save(storeKey, { ...seen, [section]: key });
        }
        emit();
      })
      .catch(() => {});
  }
}

/** Marks what the user has now seen: opening News clears the top dot, opening a section clears its dot. */
function markSeen(path: string) {
  const section = NEWS_SECTIONS.find((s) => s === path);
  if (!section) return;
  let changed = forcedNav || forcedTabs.has(section);
  forcedNav = false;
  forcedTabs.delete(section);
  const nav = load<Keys>(NAV_SEEN_KEY, {});
  const tabs = load<Keys>(TAB_SEEN_KEY, {});
  for (const s of NEWS_SECTIONS) if (latest[s] && nav[s] !== latest[s]) ((nav[s] = latest[s]), (changed = true));
  if (latest[section] && tabs[section] !== latest[section]) ((tabs[section] = latest[section]), (changed = true));
  save(NAV_SEEN_KEY, nav);
  save(TAB_SEEN_KEY, tabs);
  if (changed) emit();
}

let testApplied = false;

/** Admin test mode: show every dot once per page load. */
function forceTestDots() {
  if (testApplied) return;
  testApplied = true;
  forcedNav = true;
  forcedTabs = new Set(NEWS_SECTIONS);
  emit();
}

export interface NewsDots {
  nav: boolean;
  tabs: Record<NewsSection, boolean>;
}

function readDots(): NewsDots {
  const nav = load<Keys>(NAV_SEEN_KEY, {});
  const tabs = load<Keys>(TAB_SEEN_KEY, {});
  const has = (seen: Keys, s: NewsSection) => !!latest[s] && !!seen[s] && seen[s] !== latest[s];
  return {
    nav: forcedNav || NEWS_SECTIONS.some((s) => has(nav, s)),
    tabs: Object.fromEntries(NEWS_SECTIONS.map((s) => [s, forcedTabs.has(s) || has(tabs, s)])) as Record<NewsSection, boolean>,
  };
}

let cached: { version: number; dots: NewsDots } | null = null;
const NO_DOTS: NewsDots = { nav: false, tabs: Object.fromEntries(NEWS_SECTIONS.map((s) => [s, false])) as Record<NewsSection, boolean> };

function snapshot(): NewsDots {
  if (!cached || cached.version !== version) cached = { version, dots: readDots() };
  return cached.dots;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/**
 * Checks for news on page load and returns which dots to show. `path` is the current page (visiting News clears
 * dots); `admin` turns on the test dots when TEST_DOTS_FOR_ADMINS is set.
 */
export function useNewsDots(path: string, admin: boolean): NewsDots {
  const dots = useSyncExternalStore(subscribe, snapshot, () => NO_DOTS);
  useEffect(startCheck, []);
  useEffect(() => {
    if (admin && TEST_DOTS_FOR_ADMINS) forceTestDots();
  }, [admin]);
  // Re-run when a check finishes too, so news that arrives while the user is already on that page counts as seen.
  useEffect(() => markSeen(path), [path, dots, admin]);
  return dots;
}
