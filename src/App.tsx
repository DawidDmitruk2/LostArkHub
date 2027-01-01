import { Suspense, lazy, useEffect } from "react";
import { Account } from "./components/Account";
import { Starfield } from "./components/Starfield";
import { TabMenu } from "./components/TabMenu";
import { useAuth } from "./lib/auth";
import { CONTACT, FEEDBACK_URL } from "./lib/contact";
import { useNewsDots, type NewsDots } from "./lib/newsAlerts";
import { linkHandler, usePath } from "./lib/router";
import { NEWS_PATHS } from "./lib/newsTabs";
import { Home } from "./pages/Home";
import { Builds, Codex, Friends, Groups, Guides, InfusionSim, News, Notepad, Part1Guides, Part1Raids, Planner, Privacy, Raids, RefiningSim, Shared, Terms, Transfer, preloadPages } from "./pages/lazy";

/** Character profile design with sample data, at /armory. Local dev server only: production builds leave it out. */
const Armory = import.meta.env.DEV ? lazy(() => import("./pages/Armory")) : null;

const TABS = [
  { path: "/", label: "Home" },
  { path: "/planner", label: "Planner" },
  { path: "/raids", label: "Raids" },
  { path: "/guides", label: "Guides" },
  { path: "/codex", label: "Codex" },
  { path: "/news", label: "News" },
];

const EXTRAS = [
  { path: "/extras/groups", label: "Raid group planner", hint: "Build 4- or 8-player groups" },
  { path: "/extras/notepad", label: "Notepad", hint: "Your own notes and links" },
  { path: "/extras/transfer", label: "Transfer checklist", hint: "Get ready for Part 2 and Smilegate" },
];

/** The Part 1 versions of these tabs. No menu links to them; the site owner (ADMIN_EMAILS) can open them by address. Hidden, not secret: the site's code is public. */
const PART1 = [
  { path: "/old/raids", label: "Raids" },
  { path: "/old/builds", label: "Builds" },
  { path: "/old/guides", label: "Guides" },
];

const PAGE_TITLES: Record<string, string> = {
  "/friends": "Friends",
  "/builds": "Class builds",
  "/codex": "Item codex",
  "/guides/infusion": "Magick Infusion sim",
  "/guides/refining": "Refining sim",
  "/news/tldr": "TL;DR",
  "/privacy": "Privacy policy",
  "/terms": "Terms of use",
  ...Object.fromEntries(EXTRAS.map((e) => [e.path, e.label])),
  ...Object.fromEntries(PART1.map((e) => [e.path, `${e.label} (Part 1)`])),
};

function NotFound() {
  return (
    <section className="page page--center">
      <h1>Page not found</h1>
      <p className="muted">That page doesn't exist.</p>
      <a href="/" onClick={linkHandler("/")} className="btn">
        Back home
      </a>
    </section>
  );
}

/** Owner only; everyone else gets the usual "not found". Waits for sign-in first, so a reload doesn't flash it. */
function Part1Page({ path }: { path: string }) {
  const { status, user } = useAuth();
  if (status === "loading") return <section className="page page--loading" />;
  if (user?.admin) {
    if (path === "/old/raids" || path.startsWith("/old/raids/")) return <Part1Raids slug={path.split("/")[3]} />;
    if (path === "/old/builds") return <Builds part1 />;
    if (path === "/old/guides") return <Part1Guides />;
  }
  return <NotFound />;
}

function Page({ path, dots }: { path: string; dots: NewsDots }) {
  if (path === "/") return <Home />;
  if (path === "/planner") return <Planner />;
  if (path === "/raids" || path.startsWith("/raids/")) return <Raids />;
  if (path === "/builds") return <Builds />;
  if (path === "/guides") return <Guides />;
  if (path === "/codex") return <Codex />;
  if (path === "/guides/infusion") return <InfusionSim />;
  if (path === "/guides/refining") return <RefiningSim />;
  if (path.startsWith("/old/")) return <Part1Page path={path} />;
  if (NEWS_PATHS.includes(path)) return <News path={path} dots={dots} />;
  // TL;DR used to live under Extras.
  if (path === "/extras/tldr") return <News path="/news/tldr" dots={dots} />;
  if (path === "/friends") return <Friends />;
  if (path.startsWith("/share/")) return <Shared id={path.slice("/share/".length)} />;
  if (path === "/extras" || path === "/extras/groups") return <Groups />;
  if (path === "/extras/notepad") return <Notepad />;
  if (path === "/extras/transfer") return <Transfer />;
  if (Armory && path === "/armory") return <Armory />;
  if (path === "/privacy") return <Privacy />;
  if (path === "/terms") return <Terms />;
  if (path === "/auth/callback")
    return (
      <section className="page page--center">
        <p className="muted">Signing you in…</p>
      </section>
    );
  return <NotFound />;
}

export default function App({ initialPath }: { initialPath?: string }) {
  const livePath = usePath();
  const path = initialPath ?? livePath;
  const active = TABS.find((t) => (t.path === "/" ? path === "/" : path.startsWith(t.path) || (t.path === "/guides" && path === "/builds")));
  const inExtras = path === "/extras" || path.startsWith("/extras/");
  const shared = path.startsWith("/share/");
  const title = shared ? "Shared raid groups" : PAGE_TITLES[path] ?? (active && active.path !== "/" ? active.label : inExtras ? EXTRAS[0].label : null);

  const { user } = useAuth();
  // Checks for new news on every page load; red dots on the News tab and its sections until they're visited.
  const newsDots = useNewsDots(path, !!user?.admin);

  // Old link: TL;DR moved from Extras to a News tab.
  useEffect(() => {
    if (!initialPath && livePath === "/extras/tldr") {
      window.history.replaceState(null, "", "/news/tldr");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }, [initialPath, livePath]);

  useEffect(() => {
    if (!initialPath) preloadPages();
  }, [initialPath]);

  useEffect(() => {
    document.title = title ? `${title} · Lost Ark Hub` : "Lost Ark Hub";
  }, [title]);

  return (
    <>
      <Starfield />
      <header className="topbar">
        <div className="wrap topbar__inner">
          <a href="/" onClick={linkHandler("/")} className="brand">
            <svg viewBox="0 0 64 64" width="22" height="22" aria-hidden="true">
              <path d="M32 8 52 32 32 56 12 32Z" fill="none" stroke="currentColor" strokeWidth="5" />
              <path d="M32 20 42 32 32 44 22 32Z" fill="currentColor" />
            </svg>
            <span>Lost Ark Hub</span>
          </a>
          {/* A shared group is a page of its own: friends see just the group. */}
          {!shared && (
            <>
              <nav className="tabs" aria-label="Main">
                {TABS.map((t) => (
                  <a
                    key={t.path}
                    href={t.path}
                    onClick={linkHandler(t.path)}
                    className="tab"
                    aria-current={active?.path === t.path ? "page" : undefined}
                  >
                    {t.label}
                    {t.path === "/news" && newsDots.nav && <span className="newdot" role="img" aria-label="New news" />}
                  </a>
                ))}
                <TabMenu label="Extras" items={EXTRAS} path={path} active={inExtras} />
              </nav>
              <Account />
            </>
          )}
        </div>
      </header>

      <main className="wrap">
        {/* Empty while a page's code loads (normally already prefetched); keeps the footer from jumping up. */}
        <Suspense fallback={<section className="page page--loading" />}>
          <Page path={path} dots={newsDots} />
        </Suspense>
      </main>

      <footer className="footer">
        <div className="wrap">
          <p className="muted small">
            Fan-made site, not affiliated with Smilegate RPG or Amazon Games. Lost Ark is a trademark of Smilegate RPG. Game images and artwork © Smilegate RPG. Guide links
            go to Lost Ark Nexus and Maxroll; news comes from playlostark.com; character data from lostark.bible; raid gold from
            the community Tylobic rewards sheet and minimum DPS from the community boss-data sheet. Part 2 raid requirements, gold and
            simulator odds come from Smilegate's Korean site; drops and item sources from Korean fan sites.
          </p>
          <p className="footer__feedback">
            Found a mistake or have an idea? Send feedback to <a href={FEEDBACK_URL}>{CONTACT}</a>
          </p>
          <nav className="footer__links" aria-label="Legal">
            <a href="/privacy" onClick={linkHandler("/privacy")}>
              Privacy policy
            </a>
            <a href="/terms" onClick={linkHandler("/terms")}>
              Terms of use
            </a>
          </nav>
        </div>
      </footer>
    </>
  );
}
