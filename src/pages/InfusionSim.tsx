import { useState } from "react";
import { GRADES, KINDS, MAX_PHASE, PHASES, averageInfusions, infuse, infuseUntil, isSkill, newSlot, save, transmute, type Line, type Slot } from "../lib/infusion";
import { linkHandler } from "../lib/router";

const SLOTS = ["Halidom", "Sigil", "Necklace", "Earring 1", "Earring 2", "Ring 1", "Ring 2", "Bracelet"];
const nf = new Intl.NumberFormat("en-US");

const GOALS: { label: string; done: (l: Line[]) => boolean }[] = [
  { label: "1 skill line", done: (l) => l.filter(isSkill).length >= 1 },
  { label: "2 skill lines", done: (l) => l.filter(isSkill).length >= 2 },
  { label: "3 skill lines", done: (l) => l.filter(isSkill).length >= 3 },
  { label: "1 skill line, High or better", done: (l) => l.filter((x) => isSkill(x) && x.grade >= 3).length >= 1 },
  { label: "2 skill lines, High or better", done: (l) => l.filter((x) => isSkill(x) && x.grade >= 3).length >= 2 },
];

export function InfusionSim() {
  const [slots, setSlots] = useState<Slot[]>(() => SLOTS.map(newSlot));
  const [at, setAt] = useState(2);
  const [support, setSupport] = useState(false);
  const [goal, setGoal] = useState(1);
  const s = slots[at];
  const set = (next: Slot) => setSlots(slots.map((x, i) => (i === at ? next : x)));
  const kindName = (l: Line) => KINDS[l.kind][support ? "support" : "dps"];
  const maxed = s.phase >= MAX_PHASE;
  const step = maxed ? null : PHASES[s.phase - 1];

  const lineView = (l: Line, i: number, rolled: boolean) => (
    <li key={i} className={`sim__line ${isSkill(l) ? "sim__line--good" : ""}`}>
      <strong>{kindName(l)}</strong>
      <span className={`sim__tag sim__tag--${l.grade}`}>{GRADES[l.grade].name}</span>
      {rolled && (
        <span className="sim__actions">
          <button className="sim__small" disabled={!s.transmutesLeft} onClick={() => set(transmute(s, i, "kind"))} aria-label={`Reroll the type of line ${i + 1}`}>
            Reroll type
          </button>
          <button className="sim__small" disabled={!s.transmutesLeft} onClick={() => set(transmute(s, i, "grade"))} aria-label={`Reroll the grade of line ${i + 1}`}>
            Reroll grade
          </button>
        </span>
      )}
    </li>
  );

  return (
    <section className="page">
      <header className="page__head">
        <h1>Magick Infusion sim</h1>
        <p className="muted">
          Uses the official Korean odds from December 23, 2026. <a href="/guides" onClick={linkHandler("/guides")}>Back to guides</a>
        </p>
      </header>
      <div className="sim__chips" role="group" aria-label="Slot">
        {SLOTS.map((name, i) => (
          <button key={name} className="sim__chip" aria-pressed={i === at} onClick={() => setAt(i)}>
            {name}
            <small>P{slots[i].phase}</small>
          </button>
        ))}
      </div>
      <div className="sim">
        <div className="sim__panel">
          <div>
            <h2>
              Phase {s.phase}
              {maxed && " (max)"}
            </h2>
            <p className="muted small">{step ? `${nf.format(s.xp)} / ${nf.format(step.need)} XP · ${(step.chance * 100).toFixed(1)}% to go up right away` : "No more Phase XP. You can still roll new lines."}</p>
          </div>
          <div className="sim__bar" aria-hidden="true">
            <span style={{ width: `${step ? (s.xp / step.need) * 100 : 100}%` }} />
          </div>

          <h2>New roll</h2>
          <ol className="sim__lines" aria-live="polite">
            {s.rolled ? s.rolled.map((l, i) => lineView(l, i, true)) : <li className="sim__line sim__line--empty">Infuse to roll 3 lines</li>}
          </ol>
          {s.rolled && <p className="muted small">{s.transmutesLeft} of 3 transmutes left. Saving gives them up and replaces all 3 saved lines.</p>}
          <div className="sim__actions">
            <button className="btn" onClick={() => set(infuse(s))}>
              Infuse
            </button>
            <button className="btn btn--ghost" disabled={!s.rolled} onClick={() => set(save(s))}>
              Save lines
            </button>
            <button className="btn btn--ghost" disabled={maxed} onClick={() => set(infuseUntil(s, (x) => x.phase > s.phase))}>
              Infuse until phase up
            </button>
          </div>

          <h2>Saved on this slot</h2>
          <ol className="sim__lines">{s.saved ? s.saved.map((l, i) => lineView(l, i, false)) : <li className="sim__line sim__line--empty">Nothing saved</li>}</ol>
        </div>

        <aside className="sim__panel">
          <div className="sim__chips" role="group" aria-label="Role">
            <button className="sim__chip" aria-pressed={!support} onClick={() => setSupport(false)}>
              DPS
            </button>
            <button className="sim__chip" aria-pressed={support} onClick={() => setSupport(true)}>
              Support
            </button>
          </div>
          <dl className="sim__stats">
            <dt>Infusions</dt>
            <dd>{nf.format(s.infusions)}</dd>
            <dt>Transmutes</dt>
            <dd>{nf.format(s.transmutes)}</dd>
            <dt>Average to next phase</dt>
            <dd>{maxed ? "–" : `${averageInfusions(s.phase).toFixed(0)} infusions`}</dd>
            <dt>All slots</dt>
            <dd>{nf.format(slots.reduce((a, x) => a + x.infusions, 0))}</dd>
          </dl>
          <h2>Roll for a goal</h2>
          <p className="muted small">Skill lines are Skill Power and Skill Damage. Infuses without transmuting until the roll has them.</p>
          <select value={goal} onChange={(e) => setGoal(Number(e.target.value))} aria-label="Goal">
            {GOALS.map((g, i) => (
              <option key={g.label} value={i}>
                {g.label}
              </option>
            ))}
          </select>
          <div className="sim__actions">
            <button className="btn" onClick={() => set(infuseUntil(s, (x) => !!x.rolled && GOALS[goal].done(x.rolled)))}>
              Roll until I get it
            </button>
            <button className="btn btn--ghost" onClick={() => set(newSlot())}>
              Reset slot
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}
