import { useEffect } from "react";
import { Account } from "./components/Account";
import { Starfield } from "./components/Starfield";
import { linkHandler, usePath } from "./lib/router";
import { Builds } from "./pages/Builds";
import { Home } from "./pages/Home";
import { News } from "./pages/News";
import { Planner } from "./pages/Planner";
import { Raids } from "./pages/Raids";

const TABS = [
  { path: "/", label: "Home" },
  { path: "/planner", label: "Planner" },
  { path: "/raids", label: "Raids" },
  { path: "/builds", label: "Builds" },
  { path: "/news", label: "News" },
];

function Page({ path }: { path: string }) {
  if (path === "/") return <Home />;
  if (path === "/planner") return <Planner />;
  if (path === "/raids" || path.startsWith("/raids/")) return <Raids slug={path.split("/")[2]} />;
  if (path === "/builds") return <Builds />;
  if (path === "/news") return <News />;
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

  useEffect(() => {
    document.title = active && active.path !== "/" ? `${active.label} · Lost Ark Hub` : "Lost Ark Hub";
  }, [active]);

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
