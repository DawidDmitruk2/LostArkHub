import { useState } from "react";
import { ANCIENT_ILVL, GEAR, MAX_REFINE, averageConversions, convert, convertUntil, effectsFor, isFinished, isSpecialLine, newPiece, refine, type Effect, type GearKind, type Piece } from "../lib/refining";
import { linkHandler } from "../lib/router";

const nf = new Intl.NumberFormat("en-US");
const fmt = (e: Effect, v: number) => (e.percent ? `+${v.toFixed(2)}%` : `+${nf.format(v)}`);

export function RefiningSim() {
  const [piece, setPiece] = useState<Piece>(() => newPiece("weapon"));
  const [line, setLine] = useState(0);
  const [effect, setEffect] = useState(0);
  const [spark, setSpark] = useState(false);
  const gear = GEAR.find((g) => g.id === piece.gear)!;
  const options = effectsFor(piece.gear, line);
  const current = piece.lines[line];
  const done = !!current && (isFinished(current) || (current.effect === effect && (current.spark || !spark)));
  const start = (id: GearKind) => setPiece(newPiece(id));
  // With Spark on the best effect the game locks the line, so the average only holds for that target.
  const average = spark && effect !== 0 ? null : averageConversions(options[effect].chance, spark && !current?.spark);

  return (
    <section className="page">
      <header className="page__head">
        <h1>Refining sim</h1>
        <p className="muted">
          For Tier 4 Ancient gear, with the official Korean odds from December 23, 2026. <a href="/guides" onClick={linkHandler("/guides")}>Back to guides</a>
        </p>
      </header>
      <div className="sim__chips" role="group" aria-label="Gear">
        {GEAR.map((g) => (
          <button key={g.id} className="sim__chip" aria-pressed={g.id === piece.gear} onClick={() => start(g.id)}>
            {g.name}
          </button>
        ))}
      </div>
      <div className="sim">
        <div className="sim__panel">
          <div>
            <h2>
              Refine {piece.lines.length} · item level {ANCIENT_ILVL + 5 * piece.lines.length}
            </h2>
            <p className="muted small">{gear.slots}. Refining always works, adds 5 item levels and unlocks a random effect.</p>
          </div>
          <ol className="sim__lines" aria-live="polite">
            {Array.from({ length: MAX_REFINE }, (_, i) => {
              const l = piece.lines[i];
              if (!l)
                return (
                  <li key={i} className="sim__line sim__line--empty">
                    Line {i + 1}: locked{isSpecialLine(i) && " (special line)"}
                  </li>
                );
              const e = effectsFor(piece.gear, i)[l.effect];
              return (
                <li key={i} className={`sim__line ${l.effect === 0 ? "sim__line--good" : ""}`}>
                  <strong>{e.name}</strong>
                  <span>{fmt(e, l.value)}</span>
                  {l.spark && <span className="sim__tag sim__tag--4">Spark</span>}
                  <span className="sim__actions">
                    <button className="sim__small" disabled={isFinished(l)} onClick={() => setPiece(convert(piece, i))} aria-label={`Convert line ${i + 1}`}>
                      {isFinished(l) ? "Finished" : "Convert"}
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="sim__actions">
            <button className="btn" disabled={piece.lines.length >= MAX_REFINE} onClick={() => setPiece(refine(piece))}>
              Refine
            </button>
            <button className="btn btn--ghost" onClick={() => start(piece.gear)}>
              New piece
            </button>
          </div>
          <p className="muted small">
            Spark (5% per roll) gives a line its top value for good, even when you convert it. For supports, Maximization becomes Protection and Proficiency becomes Stigmata.
          </p>
        </div>

        <aside className="sim__panel">
          <dl className="sim__stats">
            <dt>Same-grade pieces used</dt>
            <dd>{piece.lines.length}</dd>
            <dt>Conversions</dt>
            <dd>{nf.format(piece.conversions)}</dd>
          </dl>
          <h2>Convert for an effect</h2>
          <select
            value={line}
            onChange={(e) => {
              setLine(Number(e.target.value));
              setEffect(0);
            }}
            aria-label="Line"
          >
            {Array.from({ length: MAX_REFINE }, (_, i) => (
              <option key={i} value={i}>
                Line {i + 1}
              </option>
            ))}
          </select>
          <select value={effect} onChange={(e) => setEffect(Number(e.target.value))} aria-label="Effect">
            {options.map((o, i) => (
              <option key={o.name} value={i}>
                {o.name} ({o.chance * 100}%)
              </option>
            ))}
          </select>
          <label className="small">
            <input type="checkbox" checked={spark} onChange={(e) => setSpark(e.target.checked)} /> With Spark
          </label>
          <p className="muted small">{average === null ? "A line that gets Spark and its best effect is locked, so this may stop early." : `About ${average.toFixed(0)} conversions on average.`}</p>
          <div className="sim__actions">
            <button className="btn" disabled={!current || done} onClick={() => setPiece(convertUntil(piece, line, effect, spark))}>
              Convert until I get it
            </button>
          </div>
          {!current && <p className="muted small">Refine to unlock line {line + 1} first.</p>}
        </aside>
      </div>
    </section>
  );
}
