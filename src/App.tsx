import { Builds } from "./components/Builds";
import { Raids } from "./components/Raids";
import { Timers } from "./components/Timers";

export default function App() {
  return (
    <>
      <header className="topbar">
        <div className="wrap topbar__inner">
          <a href="#top" className="brand">
            <svg viewBox="0 0 64 64" width="26" height="26" aria-hidden="true">
              <path d="M32 8 52 32 32 56 12 32Z" fill="none" stroke="currentColor" strokeWidth="5" />
              <path d="M32 20 42 32 32 44 22 32Z" fill="currentColor" />
            </svg>
            Lost Ark Hub
          </a>
          <nav aria-label="Sections">
            <a href="#timers">Timers</a>
            <a href="#raids">Raids</a>
            <a href="#builds">Builds</a>
          </nav>
        </div>
      </header>

      <main id="top" className="wrap">
        <section className="hero">
          <p className="eyebrow">Your Arkesia dashboard</p>
          <h1>Reset timers, raid notes and build links, all on one page.</h1>
          <p className="muted">Built for checking quickly between raids. Nothing to log in to, and your checklists stay in this browser.</p>
        </section>
        <Timers />
        <Raids />
        <Builds />
      </main>

      <footer className="footer">
        <div className="wrap">
          <p className="muted small">
            Fan-made site, not affiliated with Smilegate RPG or Amazon Games. Lost Ark is a trademark of its respective owners.
          </p>
        </div>
      </footer>
    </>
  );
}
