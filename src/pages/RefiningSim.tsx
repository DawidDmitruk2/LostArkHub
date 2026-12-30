import { useState } from "react";
import { Dropdown } from "../components/Dropdown";
import { GameMenu, Gold, RerollButton } from "../components/GameMenu";
import { InfoTip } from "../components/InfoTip";
import {
  ANCIENT_ILVL, averageConversions, convert, convertUntil, EFFECT_INFO, effectsFor, isFinished, isSpecialLine, MAX_REFINE, newPiece, PIECES, refine, REFINE_COST, valueTier,
  type Effect, type GearKind, type Piece,
} from "../lib/refining";
import { linkHandler } from "../lib/router";

const nf = new Intl.NumberFormat("en-US");
const fmt = (e: Effect, v: number) => (e.percent ? `+${v.toFixed(2)}%` : `+${nf.format(v)}`);
const levelName = (n: number) => (n ? `Refine ${n}` : "Not refined");
const LINES = Array.from({ length: MAX_REFINE }, (_, i) => i);

/** The menu's two halves, each with two groups of pieces. */
const HALVES: { label: string; groups: { title: string; gear: GearKind }[] }[] = [
  { label: "Gear Refining", groups: [{ title: "Weapons", gear: "weapon" }, { title: "Armor", gear: "armor" }] },
  { label: "Accessory Refining", groups: [{ title: "Artifacts", gear: "artifact" }, { title: "Accessories", gear: "accessory" }] },
];
const halfOf = (gear: GearKind) => HALVES.findIndex((h) => h.groups.some((g) => g.gear === gear));

export function RefiningSim() {
  const [pieces, setPieces] = useState<Piece[]>(() => PIECES.map((p) => newPiece(p.gear)));
  const [at, setAt] = useState(0);
  const [line, setLine] = useState(0);
  const [effect, setEffect] = useState(0);
  const [spark, setSpark] = useState(false);
  const piece = pieces[at];
  const { name, icon, gear } = PIECES[at];
  const half = halfOf(gear);
  const cost = REFINE_COST[gear];
  const level = piece.lines.length;
  const maxed = level >= MAX_REFINE;
  const set = (next: Piece) => setPieces(pieces.map((p, i) => (i === at ? next : p)));

  const options = effectsFor(gear, line);
  const current = piece.lines[line];
  const done = !!current && (isFinished(current) || (current.effect === effect && (current.spark || !spark)));
  // A line with Spark is finished once it gets the best effect, so going for another one can end there instead.
  const chance = options[effect].chance;
  const canLock = effect !== 0 && (spark || !!current?.spark);
  const stops = canLock ? chance + options[0].chance : chance;
  const average = averageConversions(stops, spark && !current?.spark);

  const goldOf = (p: Piece) => p.lines.length * REFINE_COST[p.gear].refine + p.conversions * REFINE_COST[p.gear].convert;
  const total = (f: (p: Piece) => number) => pieces.reduce((a, p) => a + f(p), 0);

  return (
    <section className="page">
      <header className="page__head">
        <h1>Refining sim</h1>
        <p className="muted">
          The game's menu for Tier 4 Ancient gear, with the official Korean odds from December 23, 2026. <a href="/guides" onClick={linkHandler("/guides")}>Back to guides</a>
        </p>
      </header>

      <GameMenu
        kind="refining"
        at={at}
        onPick={setAt}
        groups={HALVES[half].groups.map((g) => ({
          title: g.title,
          slots: PIECES.map((p, index) => ({ ...p, index, note: levelName(pieces[index].lines.length) })).filter((p) => p.gear === g.gear),
        }))}
      >
        <div className="gm__halves" role="group" aria-label="Kind of gear">
          {HALVES.map((h, i) => (
            <button key={h.label} type="button" aria-pressed={i === half} onClick={() => i !== half && setAt(PIECES.findIndex((p) => p.gear === h.groups[0].gear))}>
              {h.label}
            </button>
          ))}
        </div>
        <div className="gm__item gm__item--anvil">
          <span className="gm__frame gm__frame--big">
            <img src={`/sim/${icon}.webp`} alt="" width={76} height={76} />
          </span>
          <h3>Ancient {name}</h3>
          <p className="gm__step">
            <span>
              {levelName(level)} ({ANCIENT_ILVL + 5 * level})
            </span>
            {!maxed && (
              <>
                <i aria-hidden="true">›››</i>
                <b>
                  Refine {level + 1} ({ANCIENT_ILVL + 5 * (level + 1)})
                </b>
              </>
            )}
          </p>
        </div>

        <div className="gm__refine">
          <div>
            <h4 className="gm__label">Unlocked effects</h4>
            <ol className="gm__stones" aria-live="polite">
              {LINES.map((i) => {
                const l = piece.lines[i];
                const special = isSpecialLine(i) ? "gm__stone--special" : "";
                if (!l)
                  return (
                    <li key={i} className={`gm__stone ${special}`}>
                      <svg viewBox="0 0 20 24" width="16" height="19" role="img" aria-label={`Line ${i + 1} locked`}>
                        <path d="M5.5 10V6.5a4.5 4.5 0 0 1 9 0V10" fill="none" stroke="currentColor" strokeWidth="2" />
                        <rect x="3" y="10" width="14" height="11" rx="1.5" fill="currentColor" />
                      </svg>
                    </li>
                  );
                const e = effectsFor(gear, i)[l.effect];
                return (
                  <li key={i} className={`gm__stone is-open ${special} ${isFinished(l) ? "is-done" : ""}`}>
                    {l.spark && (
                      <span className="gm__spark" role="img" aria-label="Spark" title="Spark: always the highest value">
                        ✦
                      </span>
                    )}
                    <span>
                      {EFFECT_INFO[e.name] ? (
                        <InfoTip label={e.name}>
                          <p>{EFFECT_INFO[e.name].what}</p>
                          <p className="muted">{EFFECT_INFO[e.name].support}</p>
                          <p className="muted">{EFFECT_INFO[e.name].note}</p>
                        </InfoTip>
                      ) : (
                        e.name
                      )}{" "}
                      <b className={`gm__value--${valueTier(e, l)}`}>{fmt(e, l.value)}</b>
                    </span>
                    {isFinished(l) ? (
                      <span className="gm__finished">Finished</span>
                    ) : (
                      <RerollButton label={`Convert line ${i + 1}`} disabled={false} onClick={() => set(convert(piece, i))} />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="gm__side">
            <h4>Effect conversion</h4>
            <img src={`/items/tuning-${gear}.webp`} alt="Tuning Stone" width={44} height={44} />
            <span>
              Stone <b>1</b>
            </span>
            <span>Conversion cost</span>
            <Gold n={cost.convert} />
          </div>
        </div>

        <dl className="gm__cost">
          <dt>
            <img src={`/sim/${icon}.webp`} alt="" width={30} height={30} /> Ancient {name}
          </dt>
          <dd>
            <b>1</b>
          </dd>
          <dt>Refining cost</dt>
          <dd>
            <Gold n={cost.refine} />
          </dd>
          <dt>Gold spent on this piece</dt>
          <dd>
            <Gold n={goldOf(piece)} />
          </dd>
        </dl>
        <div className="gm__actions">
          <button type="button" className="gm__btn" disabled={maxed} onClick={() => set(refine(piece))}>
            {maxed ? "Fully refined" : "Refine"}
          </button>
        </div>
      </GameMenu>

      <div className="simtools">
        <section>
          <h2>Convert for an effect</h2>
          <div className="simtools__menus">
            <Dropdown
              label="Line"
              options={LINES.map((i) => ({ label: `Line ${i + 1}` }))}
              value={line}
              onChange={(i) => {
                setLine(i);
                setEffect(0);
              }}
            />
            <Dropdown label="Effect" options={options.map((o) => ({ label: `${o.name} (${o.chance * 100}%)` }))} value={effect} onChange={setEffect} />
          </div>
          <label className="small">
            <input type="checkbox" checked={spark} onChange={(e) => setSpark(e.target.checked)} /> With Spark
          </label>
          <dl className="simtools__avg" aria-live="polite">
            <dt>Average gold</dt>
            <dd>
              <Gold n={Math.round(average * cost.convert)} />
            </dd>
            <dt>Average conversions</dt>
            <dd>{average < 10 ? average.toFixed(1) : nf.format(Math.round(average))}</dd>
            <dt>Average Tuning Stones</dt>
            <dd>{nf.format(Math.round(average))}</dd>
            {!maxed && (
              <>
                <dt>Refining to 5 first (always works)</dt>
                <dd>
                  <Gold n={(MAX_REFINE - level) * cost.refine} />
                </dd>
              </>
            )}
          </dl>
          {canLock && (
            <p className="muted small">
              {((chance / stops) * 100).toFixed(0)}% chance to get it: a Spark line is finished for good if it rolls {options[0].name} first.
            </p>
          )}
          <div className="simtools__row">
            <button className="btn" disabled={!current || done} onClick={() => set(convertUntil(piece, line, effect, spark))}>
              Convert until I get it
            </button>
            <button className="btn btn--ghost" onClick={() => set(newPiece(gear))}>
              Reset piece
            </button>
          </div>
          {!current && <p className="muted small">Refine to unlock line {line + 1} first.</p>}
        </section>
        <section>
          <h2>Spent</h2>
          <table className="simtools__spent">
            <thead>
              <tr>
                <th />
                <th>This piece</th>
                <th>All pieces</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Gold</th>
                <td>{nf.format(goldOf(piece))}</td>
                <td>{nf.format(total(goldOf))}</td>
              </tr>
              <tr>
                <th>Tuning Stones</th>
                <td>{nf.format(piece.conversions)}</td>
                <td>{nf.format(total((p) => p.conversions))}</td>
              </tr>
              <tr>
                <th>Same pieces used</th>
                <td>{level}</td>
                <td>{nf.format(total((p) => p.lines.length))}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
      <p className="muted small">
        Spark (5% per roll) gives a line its top value for good, even when you convert it. For supports, Maximization becomes Protection and Proficiency becomes Stigmata. Accessory costs are from Smilegate's guide; the
        rest are from Korean players, collected by{" "}
        <a href="https://loadex.pages.dev/refining/" target="_blank" rel="noopener noreferrer">
          LOADEX
        </a>
        .
      </p>
    </section>
  );
}
