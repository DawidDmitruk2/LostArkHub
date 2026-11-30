import { useEffect } from "react";
import { Account } from "./components/Account";
import { Starfield } from "./components/Starfield";
import { linkHandler, usePath } from "./lib/router";
import { Builds } from "./pages/Builds";
import { Friends } from "./pages/Friends";
import { Groups } from "./pages/Groups";
import { Guides } from "./pages/Guides";
import { Home } from "./pages/Home";
import { News } from "./pages/News";
import { Notepad } from "./pages/Notepad";
import { Planner } from "./pages/Planner";
import { Raids } from "./pages/Raids";
import { Tldr } from "./pages/Tldr";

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
  { path: "/extras/tldr", label: "TL;DR", hint: "TL;DR of latest news" },
  { path: "/extras/notepad", label: "Notepad", hint: "Your own notes and links" },
];

const PAGE_TITLES: Record<string, string> = {
  "/friends": "Friends",
  "/extras/tldr": "TL;DR of latest news",
  ...Object.fromEntries(EXTRAS.filter((e) => e.path !== "/extras/tldr").map((e) => [e.path, e.label])),
};

function Page({ path }: { path: string }) {
  if (path === "/") return <Home />;
  if (path === "/planner") return <Planner />;
  if (path === "/raids" || path.startsWith("/raids/")) return <Raids slug={path.split("/")[2]} />;
  if (path === "/builds") return <Builds />;
  if (path === "/guides") return <Guides />;
  if (path === "/news" || path === "/news/korea-live" || path === "/news/balance") return <News path={path} />;
  if (path === "/friends") return <Friends />;
  if (path === "/extras" || path === "/extras/groups") return <Groups />;
  if (path === "/extras/tldr") return <Tldr />;
  if (path === "/extras/notepad") return <Notepad />;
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
  const title = active && active.path !== "/" ? active.label : (PAGE_TITLES[path] ?? (inExtras ? EXTRAS[0].label : null));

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
              </a>
            ))}
            <div className="tabmenu">
              <a
                href={EXTRAS[0].path}
                onClick={linkHandler(EXTRAS[0].path)}
                className="tab tabmenu__btn"
                aria-haspopup="true"
                aria-current={inExtras ? "page" : undefined}
              >
                Extras
                <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                  <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
              <div className="tabmenu__list">
                {EXTRAS.map((e) => (
                  <a
                    key={e.path}
                    href={e.path}
                    onClick={(ev) => {
                      linkHandler(e.path)(ev);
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
        <Page path={path} />
      </main>

      <footer className="footer">
        <div className="wrap">
          <p className="muted small">
            Fan-made site, not affiliated with Smilegate RPG or Amazon Games. Guide links go to Lost Ark Nexus and Maxroll;
            news comes from playlostark.com.
          </p>
        </div>
      </footer>
    </>
  );
}
