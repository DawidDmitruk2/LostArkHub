import { Suspense, useEffect, useRef, useState } from "react";
import { Account } from "./components/Account";
import { Snow } from "./components/Snow";
import { Starfield } from "./components/Starfield";
import { useAuth } from "./lib/auth";
import { useNewsDots, type NewsDots } from "./lib/newsAlerts";
import { linkHandler, usePath } from "./lib/router";
import { NEWS_PATHS } from "./lib/newsTabs";
import { Home } from "./pages/Home";
import { Builds, Friends, Groups, Guides, News, Notepad, Planner, Privacy, Raids, Shared, Terms, Transfer, preloadPages } from "./pages/lazy";

const TABS = [
  { path: "/", label: "Home" },
  { path: "/planner", label: "Planner" },
  { path: "/raids", label: "Raids" },
  { path: "/builds", label: "Builds" },
  { path: "/guides", label: "Guides" },
  { path: "/news", label: "News" },
];

const EXTRAS = [
  { path: "/extras/groups", label: "Raid group planner", hint: "Build 4- or 8-player groups" },
  { path: "/extras/notepad", label: "Notepad", hint: "Your own notes and links" },
  { path: "/extras/transfer", label: "Transfer checklist", hint: "Get ready for Part 2 and Smilegate" },
];

const PAGE_TITLES: Record<string, string> = {
  "/friends": "Friends",
  "/news/tldr": "TL;DR",
  "/privacy": "Privacy policy",
  "/terms": "Terms of use",
  ...Object.fromEntries(EXTRAS.map((e) => [e.path, e.label])),
};

function Page({ path, dots }: { path: string; dots: NewsDots }) {
  if (path === "/") return <Home />;
  if (path === "/planner") return <Planner />;
  if (path === "/raids" || path.startsWith("/raids/")) return <Raids slug={path.split("/")[2]} />;
  if (path === "/builds") return <Builds />;
  if (path === "/guides") return <Guides />;
  if (NEWS_PATHS.includes(path)) return <News path={path} dots={dots} />;
  // TL;DR used to live under Extras.
  if (path === "/extras/tldr") return <News path="/news/tldr" dots={dots} />;
  if (path === "/friends") return <Friends />;
  if (path.startsWith("/share/")) return <Shared id={path.slice("/share/".length)} />;
  if (path === "/extras" || path === "/extras/groups") return <Groups />;
  if (path === "/extras/notepad") return <Notepad />;
  if (path === "/extras/transfer") return <Transfer />;
  if (path === "/privacy") return <Privacy />;
  if (path === "/terms") return <Terms />;
  if (path === "/auth/callback")
    return (
      <section className="page page--center">
        <p className="muted">Signing you in…</p>
      </section>
    );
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

export default function App({ initialPath }: { initialPath?: string }) {
  const livePath = usePath();
  const path = initialPath ?? livePath;
  const active = TABS.find((t) => (t.path === "/" ? path === "/" : path.startsWith(t.path)));
  const inExtras = path === "/extras" || path.startsWith("/extras/");
  const title = path.startsWith("/share/") ? "Shared raid groups" : PAGE_TITLES[path] ?? (active && active.path !== "/" ? active.label : inExtras ? EXTRAS[0].label : null);

  const { user } = useAuth();
  // Checks for new news on every page load; red dots on the News tab and its sections until they're visited.
  const newsDots = useNewsDots(path, !!user?.admin);

  const [extrasOpen, setExtrasOpen] = useState(false);
  const extrasBox = useRef<HTMLDivElement>(null);

  // The Extras menu opens on hover (mouse) or tap/click; it closes on navigation, outside taps and Escape.
  useEffect(() => setExtrasOpen(false), [path]);
  useEffect(() => {
    if (!extrasOpen) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !extrasBox.current?.contains(e.target as Node)) setExtrasOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [extrasOpen]);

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
      <Snow />
      <header className="topbar">
        <div className="wrap topbar__inner">
          <a href="/" onClick={linkHandler("/")} className="brand">
            <svg viewBox="0 0 64 64" width="22" height="22" aria-hidden="true">
              <path d="M32 8 52 32 32 56 12 32Z" fill="none" stroke="currentColor" strokeWidth="5" />
              <path d="M32 20 42 32 32 44 22 32Z" fill="currentColor" />
            </svg>
            <span>Lost Ark Hub</span>
          </a>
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
            <div className={`tabmenu ${extrasOpen ? "is-open" : ""}`} ref={extrasBox}>
              <button
                type="button"
                onClick={() => setExtrasOpen((o) => !o)}
                className="tab tabmenu__btn"
                aria-haspopup="true"
                aria-expanded={extrasOpen}
                aria-current={inExtras ? "page" : undefined}
              >
                Extras
                <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                  <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <div className="tabmenu__list">
                {EXTRAS.map((e) => (
                  <a
                    key={e.path}
                    href={e.path}
                    onClick={(ev) => {
                      linkHandler(e.path)(ev);
                      setExtrasOpen(false);
                      (document.activeElement as HTMLElement | null)?.blur();
                    }}
                    className="tabmenu__item"
                    aria-current={path === e.path ? "page" : undefined}
                  >
                    <span>{e.label}</span>
                    <small>{e.hint}</small>
                  </a>
                ))}
              </div>
            </div>
          </nav>
          <Account />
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
            Fan-made site, not affiliated with Smilegate RPG or Amazon Games. Lost Ark is a trademark of Smilegate RPG. Guide links
            go to Lost Ark Nexus and Maxroll; news comes from playlostark.com; character data from lostark.bible; raid gold from
            the community Tylobic rewards sheet and minimum DPS from the community boss-data sheet.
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
