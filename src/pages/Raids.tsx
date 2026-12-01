import { useState } from "react";
import { CoinIcon, fmtG } from "../components/Gold";
import { modeGold, raidById } from "../data/plannerRaids";
import { MIN_DPS_SHEET, RAID_GUIDES, type RaidGuide } from "../data/raids";
import { linkHandler } from "../lib/router";

type Mode = "hard" | "nightmare";

function Guide({ raid }: { raid: RaidGuide }) {
  const [mode, setMode] = useState<Mode>("hard");
  const planned = raidById(raid.slug);
  const regular = (planned?.modes ?? []).filter((m) => !m.solo);
  const solo = planned?.modes.find((m) => m.solo);
  const tiers = [
    ...(solo ? [{ key: "solo", label: solo.label, ilvl: solo.ilvl, gold: modeGold(solo), on: false }] : []),
    ...(["normal", "hard", "nightmare"] as const).map((key, i) => ({
      key,
      label: key === "normal" ? "Normal" : raid.labels[key],
      ilvl: raid.ilvl[key],
      gold: regular[i] ? modeGold(regular[i]) : null,
      on: key === mode,
    })),
  ];
  return (
    <article className="guide">
      <header className="guide__head">
        <div>
          <p className="eyebrow">{raid.kind}</p>
          <h2>{raid.name}</h2>
          <p className="muted">{raid.intro}</p>
        </div>
        <dl className="ilvls">
          {tiers.map((t) => (
            <div key={t.key} className={t.on ? `is-on ${t.key === "nightmare" ? "is-nm" : ""}` : t.key === "solo" ? "is-solo" : ""}>
              <dt>{t.label}</dt>
              <dd>{t.ilvl}</dd>
              {t.gold && (
                <dd className="ilvls__gold" title={t.gold.bound ? `${fmtG(t.gold.unbound)} tradable + ${fmtG(t.gold.bound)} bound` : "All tradable"}>
                  <CoinIcon size={12} />
                  {fmtG(t.gold.bound + t.gold.unbound)}
                </dd>
              )}
              {t.gold && t.gold.bound > 0 && <dd className="ilvls__bound">{t.gold.unbound === 0 ? "all bound" : `${fmtG(t.gold.bound)} bound`}</dd>}
            </div>
          ))}
        </dl>
      </header>

      <div className="guide__bar">
      <div className="segmented" role="tablist" aria-label="Difficulty">
        <button role="tab" aria-selected={mode === "hard"} onClick={() => setMode("hard")}>
          {raid.labels.hard} guide
        </button>
        <button role="tab" aria-selected={mode === "nightmare"} onClick={() => setMode("nightmare")} className="segmented__nm">
          {raid.labels.nightmare} changes
        </button>
      </div>
        <a className="mindps" href={MIN_DPS_SHEET} target="_blank" rel="noopener noreferrer" title="Boss HP and the minimum team / individual DPS needed for each raid (Google Sheets)">
          <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
            <path d="M3 16h14M5 13V9M9 13V5M13 13V8M17 13V3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          Minimum DPS ↗
        </a>
      </div>

      {mode === "hard" ? (
        <>
          <section className="guide__block">
            <h3>Good to know</h3>
            <ul className="bullets">
              {raid.general.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </section>
          {raid.gates.map((gate) => (
            <section key={gate.name} className="guide__block">
              <h3>
                {gate.name} <span className="muted">· {gate.boss}</span>
              </h3>
              <ol className="mechs">
                {gate.hard.map((m) => (
                  <li key={m.name}>
                    {m.at && <span className="mechs__at">{m.at}</span>}
                    <div>
                      <strong>{m.name}</strong>
                      <p>{m.tip}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </>
      ) : (
        <>
          <p className="callout">
            Everything from the {raid.labels.hard} guide still applies. These are the differences on {raid.labels.nightmare}.
          </p>
          <section className="guide__block">
            <h3>General changes</h3>
            <ul className="bullets bullets--nm">
              {raid.nightmareGeneral.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </section>
          {raid.gates.map((gate) => (
            <section key={gate.name} className="guide__block">
              <h3>
                {gate.name} <span className="muted">· {gate.boss}</span>
              </h3>
              <ul className="bullets bullets--nm">
                {gate.nightmare.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <footer className="guide__links">
        <span className="muted small">Full guides:</span>
        {raid.links.map((l) => (
          <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="pill-link">
            {l.label} ↗
          </a>
        ))}
      </footer>
    </article>
  );
}

export function Raids({ slug }: { slug?: string }) {
  const raid = RAID_GUIDES.find((r) => r.slug === slug) ?? RAID_GUIDES[0];
  return (
    <section className="page">
      <header className="page__head">
        <h1>Raid guides</h1>
        <p className="muted">The three newest raids, from oldest to newest release. Learn the Hard version first, then check what Nightmare changes.</p>
      </header>
      <nav className="raidtabs" aria-label="Raids">
        {RAID_GUIDES.map((r) => (
          <a
            key={r.slug}
            href={`/raids/${r.slug}`}
            onClick={linkHandler(`/raids/${r.slug}`)}
            className="raidtab"
            aria-current={r.slug === raid.slug ? "page" : undefined}
          >
            <span className="raidtab__name">{r.name}</span>
            <span className="raidtab__meta">
              {r.kind} · {r.ilvl.hard}+
            </span>
          </a>
        ))}
      </nav>
      <Guide key={raid.slug} raid={raid} />
    </section>
  );
}
