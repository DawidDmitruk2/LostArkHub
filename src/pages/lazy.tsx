import { lazy } from "react";

/**
 * A tab left open across a deploy asks for chunk files that no longer exist; reload once to get the new build.
 * (Guarded so a real outage doesn't loop.)
 */
function retry<T>(chunk: Promise<T>): Promise<T> {
  return chunk.then(
    (m) => {
      sessionStorage.removeItem("lah:chunk-reload");
      return m;
    },
    (err) => {
      if (sessionStorage.getItem("lah:chunk-reload")) throw err;
      sessionStorage.setItem("lah:chunk-reload", "1");
      window.location.reload();
      return new Promise<T>(() => {});
    },
  );
}

// Every page but Home loads on demand, so the first visit only downloads what it shows. The background
// prefetch uses these directly: a failed prefetch must not reload the page.
const loaders = {
  Armory: () => import("./Armory"),
  Builds: () => import("./Builds"),
  Codex: () => import("./Codex"),
  Friends: () => import("./Friends"),
  Groups: () => import("./Groups"),
  Guides: () => import("./Guides"),
  Legal: () => import("./Legal"),
  News: () => import("./News"),
  Notepad: () => import("./Notepad"),
  Part1Raids: () => import("./Part1Raids"),
  Planner: () => import("./Planner"),
  Raids: () => import("./Raids"),
  Refining: () => import("./RefiningSim"),
  Infusion: () => import("./InfusionSim"),
  Shared: () => import("./Shared"),
  Transfer: () => import("./Transfer"),
};

export const Armory = lazy(() => retry(loaders.Armory()).then((m) => ({ default: m.Armory })));
export const Builds = lazy(() => retry(loaders.Builds()).then((m) => ({ default: m.Builds })));
export const Codex = lazy(() => retry(loaders.Codex()).then((m) => ({ default: m.Codex })));
export const Friends = lazy(() => retry(loaders.Friends()).then((m) => ({ default: m.Friends })));
export const Groups = lazy(() => retry(loaders.Groups()).then((m) => ({ default: m.Groups })));
export const Guides = lazy(() => retry(loaders.Guides()).then((m) => ({ default: m.Guides })));
export const Part1Guides = lazy(() => retry(loaders.Guides()).then((m) => ({ default: m.Part1Guides })));
export const Part1Raids = lazy(() => retry(loaders.Part1Raids()).then((m) => ({ default: m.Part1Raids })));
export const InfusionSim = lazy(() => retry(loaders.Infusion()).then((m) => ({ default: m.InfusionSim })));
export const RefiningSim = lazy(() => retry(loaders.Refining()).then((m) => ({ default: m.RefiningSim })));
export const Privacy = lazy(() => retry(loaders.Legal()).then((m) => ({ default: m.Privacy })));
export const Terms = lazy(() => retry(loaders.Legal()).then((m) => ({ default: m.Terms })));
export const News = lazy(() => retry(loaders.News()).then((m) => ({ default: m.News })));
export const Notepad = lazy(() => retry(loaders.Notepad()).then((m) => ({ default: m.Notepad })));
export const Planner = lazy(() => retry(loaders.Planner()).then((m) => ({ default: m.Planner })));
export const Raids = lazy(() => retry(loaders.Raids()).then((m) => ({ default: m.Raids })));
export const Shared = lazy(() => retry(loaders.Shared()).then((m) => ({ default: m.Shared })));
export const Transfer = lazy(() => retry(loaders.Transfer()).then((m) => ({ default: m.Transfer })));

/** Fetch the other pages in the background once the current one is up, so tab switches stay instant. */
export function preloadPages() {
  const run = () => Object.values(loaders).forEach((load) => void load().catch(() => {}));
  if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 2000);
}
