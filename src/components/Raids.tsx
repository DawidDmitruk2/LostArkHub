import { useState } from "react";
import { RAIDS, raidGuideLinks, type RaidTier } from "../data/raids";

const TIERS: ("All" | RaidTier)[] = ["All", "Legion", "Epic", "Kazeros"];

export function Raids() {
  const [tier, setTier] = useState<(typeof TIERS)[number]>("All");
  const [ilvl, setIlvl] = useState("");
  const myIlvl = Number(ilvl) || 0;

  const raids = RAIDS.filter((r) => tier === "All" || r.tier === tier);

  return (
    <section id="raids" className="section">
      <div className="section__head">
        <h2>Raid guides</h2>
        <p className="muted">
          Quick gate-by-gate refreshers. Enter your item level to see what you can enter. Item levels follow the global
          servers and can change between patches.
        </p>
      </div>

      <div className="toolbar">
        <div className="chips" role="group" aria-label="Filter by raid type">
          {TIERS.map((t) => (
            <button key={t} className="chip" aria-pressed={tier === t} onClick={() => setTier(t)}>
              {t}
            </button>
          ))}
        </div>
        <label className="field">
          <span className="small muted">Your item level</span>
          <input
            inputMode="numeric"
            placeholder="e.g. 1640"
            value={ilvl}
            onChange={(e) => setIlvl(e.target.value.replace(/[^0-9.]/g, ""))}
          />
        </label>
      </div>

      <div className="grid grid--3">
        {raids.map((r) => {
          const normalOk = myIlvl >= r.ilvl.normal;
          const hardOk = r.ilvl.hard !== undefined && myIlvl >= r.ilvl.hard;
          const status = !myIlvl ? null : hardOk ? "Hard ready" : normalOk ? "Normal ready" : "Not eligible";
          return (
            <article key={r.id} className="card raid">
              <header className="raid__head">
                <span className={`tag tag--${r.tier.toLowerCase()}`}>{r.tier}</span>
                {status && (
                  <span className={`status ${status === "Not eligible" ? "status--no" : "status--ok"}`}>{status}</span>
                )}
              </header>
              <h3>{r.name}</h3>
              <dl className="stats">
                <div>
                  <dt>Normal</dt>
                  <dd>{r.ilvl.normal}</dd>
                </div>
                <div>
                  <dt>Hard</dt>
                  <dd>{r.ilvl.hard ?? "—"}</dd>
                </div>
                <div>
                  <dt>Players</dt>
                  <dd>{r.players}</dd>
                </div>
                <div>
                  <dt>Gates</dt>
                  <dd>{r.gates.length}</dd>
                </div>
              </dl>
              <p className="muted">{r.summary}</p>
              <details>
                <summary>Gate breakdown</summary>
                <ol className="gates">
                  {r.gates.map((g) => (
                    <li key={g.name}>
                      <strong>{g.name}</strong>
                      <ul>
                        {g.mechanics.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              </details>
              <footer className="links">
                {raidGuideLinks(r).map((l) => (
                  <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label} ↗
                  </a>
                ))}
              </footer>
            </article>
          );
        })}
      </div>
    </section>
  );
}
