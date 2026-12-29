import { useCallback, useState } from "react";
import { Dropdown } from "../components/Dropdown";
import { GameMenu, Gold, RerollButton } from "../components/GameMenu";
import { Modal } from "../components/Modal";
import { amountText, averageForGoal, averageInfusions, COST, GRADES, infuse, infuseUntil, KINDS, MAX_PHASE, newSlot, phaseBonus, PHASES, powerChange, rollForGoal, save, transmute, TRANSMUTES, type Line, type Slot, type SlotType } from "../lib/infusion";
import { linkHandler } from "../lib/router";

const SLOTS: { name: string; icon: string; type: SlotType }[] = [
  { name: "Halidom", icon: "slot-halidom", type: "artifact" },
  { name: "Sigil", icon: "slot-sigil", type: "artifact" },
  { name: "Necklace", icon: "slot-necklace", type: "accessory" },
  { name: "Earring 1", icon: "slot-earring", type: "accessory" },
  { name: "Earring 2", icon: "slot-earring", type: "accessory" },
  { name: "Ring 1", icon: "slot-ring", type: "accessory" },
  { name: "Ring 2", icon: "slot-ring", type: "accessory" },
  { name: "Bracelet", icon: "slot-bracelet", type: "accessory" },
];
const nf = new Intl.NumberFormat("en-US");

/** Effects to roll for, as indexes in KINDS. */
const GOAL_KINDS: readonly (readonly number[])[] = [[0, 1], [0], [1]];
/** Goals rarer than this (in average infusions) aren't simulated; it would take too long. */
const TOO_RARE = 20_000;

/** Which slots are Halidom/Sigil and which are accessories, for the list on the left. */
const GROUPS = [
  { title: "Artifacts", type: "artifact" },
  { title: "Accessories", type: "accessory" },
] as const;

/** What saving the new lines does to Combat Power, like the game's before and after numbers but only the direction. */
function PowerChange({ slot }: { slot: Slot }) {
  const d = slot.rolled && powerChange(slot.saved, slot.rolled);
  const [look, text] = d === null ? ["", "shown after infusing"] : d > 0 ? ["up", "▲ Increases"] : d < 0 ? ["down", "▼ Decreases"] : ["", "No change"];
  return (
    <p className="gm__power" role="status">
      Combat Power <i aria-hidden="true">›››</i> <span className={look && `gm__power--${look}`}>{text}</span>
    </p>
  );
}

export function InfusionSim() {
  const [slots, setSlots] = useState<Slot[]>(() => SLOTS.map(newSlot));
  const [at, setAt] = useState(2);
  const [support, setSupport] = useState(false);
  const [want, setWant] = useState({ effect: 0, grade: 0, lines: 2, rerolls: 0 });
  const [peek, setPeek] = useState(false);
  const [asking, setAsking] = useState(false);
  const closeAsk = useCallback(() => setAsking(false), []);
  const s = slots[at];
  const { name, icon, type } = SLOTS[at];
  const cost = COST[type];
  const set = (next: Slot) => setSlots(slots.map((x, i) => (i === at ? next : x)));
  const maxed = s.phase >= MAX_PHASE;
  const step = maxed ? null : PHASES[s.phase - 1];
  const bonus = phaseBonus(type, s.phase);
  const goal = { kinds: GOAL_KINDS[want.effect], grade: want.grade, lines: want.lines };
  const { infusions: average, transmutes: controllers } = averageForGoal(goal, want.rerolls);
  const lines = s.rolled ?? [null, null, null];

  const kindName = (l: Line) => KINDS[l.kind][support ? "support" : "dps"];
  const value = (l: Line) => {
    const amount = amountText(l, type, s.phase, support);
    return (
      <span className={`gm__grade gm__grade--${l.grade}`}>
        {amount ? `${amount} (${GRADES[l.grade].name})` : GRADES[l.grade].name}
      </span>
    );
  };
  const list = (title: string, ls: Line[]) => (
    <div className="gm__effects">
      <h4>{title}</h4>
      <ul>
        {ls.map((l, i) => (
          <li key={i}>
            {kindName(l)} {value(l)}
          </li>
        ))}
      </ul>
    </div>
  );
  const saveNow = () => {
    set(save(s));
    setAsking(false);
  };

  const total = (f: (x: Slot, t: SlotType) => number) => slots.reduce((a, x, i) => a + f(x, SLOTS[i].type), 0);

  return (
    <section className="page">
      <header className="page__head">
        <h1>Magick Infusion sim</h1>
        <p className="muted">
          The game's menu with the official Korean odds from December 23, 2026. <a href="/guides" onClick={linkHandler("/guides")}>Back to guides</a>
        </p>
      </header>

      <GameMenu
        kind="infusion"
        at={at}
        onPick={(i) => {
          setAt(i);
          setPeek(false);
        }}
        groups={GROUPS.map((g) => ({
          title: g.title,
          slots: SLOTS.map((x, index) => ({ ...x, index, note: `Phase ${slots[index].phase}` })).filter((x) => x.type === g.type),
        }))}
      >
        <div className="gm__item">
          <span className="gm__frame gm__frame--big">
            <img src={`/sim/${icon}.webp`} alt="" width={76} height={76} />
          </span>
          <button type="button" className="gm__peek" aria-expanded={peek} aria-label="Phase bonus and saved effects" title="Phase bonus and saved effects" onClick={() => setPeek(!peek)}>
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <path d="M13 13l4 4M14 8.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
          {peek && (
            <div className="gm__tip">
              <div className="gm__effects">
                <h4>Phase bonus</h4>
                <p>{bonus ? `Base Attack Power +${bonus.toFixed(2)}%` : "None at phase 1"}</p>
              </div>
              {s.saved ? list("Saved effects", s.saved) : <p className="gm__dim">No saved effects</p>}
            </div>
          )}
          <h3>{name} slot</h3>
          <PowerChange slot={s} />
        </div>

        <div className="gm__phase">
          <strong>Phase {s.phase}</strong>
          <span className="gm__bar" aria-hidden="true">
            <span style={{ width: `${step ? (s.xp / step.need) * 100 : 100}%` }} />
          </span>
          <span>{step ? `${nf.format(s.xp)} / ${nf.format(step.need)}` : "Max"}</span>
        </div>

        <div className="gm__infuse">
          <ol className="gm__rows" aria-live="polite">
            {lines.map((l, i) => (
              // Like in the game's guide: Skill Power lights up on the left, the Highest grade on the right.
              <li key={i} className="gm__row">
                <span className={`gm__cell ${l?.kind === 0 ? "is-good" : ""}`}>
                  <RerollButton label={`Transmute the effect of line ${i + 1}`} disabled={!l || !s.transmutesLeft} onClick={() => set(transmute(s, i, "kind"))} />
                  <span className={l ? undefined : "gm__dim"}>
                    {l ? kindName(l) : "Effect"}
                  </span>
                </span>
                <span className={`gm__cell ${l?.grade === GRADES.length - 1 ? "is-good" : ""}`}>
                  <span className={l ? undefined : "gm__dim"}>
                    {l ? value(l) : "Grade"}
                  </span>
                  <RerollButton label={`Transmute the grade of line ${i + 1}`} disabled={!l || !s.transmutesLeft} onClick={() => set(transmute(s, i, "grade"))} />
                </span>
              </li>
            ))}
          </ol>
          <div className="gm__side">
            <h4>Transmute</h4>
            <img src={`/items/controller-${type}.webp`} alt="" width={44} height={44} />
            <span>
              Controller <b>1</b>
            </span>
            <span className={s.transmutesLeft ? "gm__left" : "gm__dim"}>{s.transmutesLeft} left</span>
          </div>
        </div>

        <div className="gm__core">
          <img src={`/items/core-${type}.webp`} alt="" width={54} height={54} />
          <span>
            {type === "artifact" ? "Artifact" : "Accessory"} cores <b>{cost.cores}</b>
          </span>
        </div>
        <dl className="gm__cost">
          <dt>Infusion cost</dt>
          <dd>
            <Gold n={cost.gold} />
          </dd>
          <dt>Gold spent on this slot</dt>
          <dd>
            <Gold n={s.infusions * cost.gold} />
          </dd>
        </dl>
        <p className="gm__hint">{s.rolled && s.transmutesLeft > 0 ? "You still have transmutes left." : ""}</p>
        <div className="gm__actions">
          <button type="button" className="gm__btn" disabled={!s.rolled} onClick={() => (s.saved || s.transmutesLeft ? setAsking(true) : saveNow())}>
            Save
          </button>
          <button type="button" className="gm__btn gm__btn--gold" onClick={() => set(infuse(s))}>
            Infuse
          </button>
        </div>
      </GameMenu>

      {asking && s.rolled && (
        <Modal label="Save effects" eyebrow={`${name} slot`} title={s.saved ? "Overwrite with the new effects?" : "Save these effects?"} onClose={closeAsk} wide>
          <div className="gmsave">
            <div className="gmsave__sets">
              {s.saved && list("Current effects", s.saved)}
              {list("New effects", s.rolled)}
            </div>
            <PowerChange slot={s} />
            {s.transmutesLeft > 0 && <p className="muted small">Saving gives up the {s.transmutesLeft} transmutes you have left.</p>}
            <div className="gm__actions">
              <button type="button" className="gm__btn" onClick={saveNow}>
                Save
              </button>
              <button type="button" className="gm__btn" onClick={closeAsk}>
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}

      <div className="simtools">
        <section>
          <h2>Roll for a goal</h2>
          <div className="simtools__menus">
            <Dropdown label="Lines" options={["1 or more", "2 or more", "All 3"].map((label) => ({ label }))} value={want.lines - 1} onChange={(i) => setWant({ ...want, lines: i + 1 })} />
            <Dropdown
              label="Effect"
              options={GOAL_KINDS.map((ks) => ({ label: ks.map((k) => KINDS[k][support ? "support" : "dps"]).join(" or ") }))}
              value={want.effect}
              onChange={(effect) => setWant({ ...want, effect })}
            />
            <Dropdown
              label="Grade"
              options={GRADES.map((g, i) => ({ label: i === 0 ? "Any grade" : i === GRADES.length - 1 ? g.name : `${g.name} or better`, className: `gm__grade--${i}` }))}
              value={want.grade}
              onChange={(grade) => setWant({ ...want, grade })}
            />
            <Dropdown
              label="Rerolls per infusion"
              options={Array.from({ length: TRANSMUTES + 1 }, (_, n) => ({ label: n === 0 ? "None" : n === 1 ? "1" : `Up to ${n}` }))}
              value={want.rerolls}
              onChange={(rerolls) => setWant({ ...want, rerolls })}
            />
          </div>
          <dl className="simtools__avg" aria-live="polite">
            <dt>Average gold</dt>
            <dd>
              <Gold n={Math.round(average * cost.gold)} />
            </dd>
            <dt>Average infusions</dt>
            <dd>{average < 10 ? average.toFixed(1) : nf.format(Math.round(average))}</dd>
            <dt>Average cores</dt>
            <dd>{nf.format(Math.round(average * cost.cores))}</dd>
            {want.rerolls > 0 && (
              <>
                <dt>Average controllers</dt>
                <dd>{controllers < 10 ? controllers.toFixed(1) : nf.format(Math.round(controllers))}</dd>
              </>
            )}
          </dl>
          <p className="muted small">
            For the {name} slot, without the price of cores{want.rerolls > 0 && " and controllers. Rerolls go where they have the best chance, and are kept when the goal is out of reach"}. {average > TOO_RARE && "This goal is too rare to roll for here."}
          </p>
          <div className="simtools__row">
            <button className="btn" disabled={average > TOO_RARE} onClick={() => set(rollForGoal(s, goal, want.rerolls, TOO_RARE * 20))}>
              Roll until I get it
            </button>
          </div>
          <div className="simtools__row">
            <button className="btn btn--ghost" disabled={maxed} onClick={() => set(infuseUntil(s, (x) => x.phase > s.phase))}>
              Infuse until phase up
            </button>
            <button className="btn btn--ghost" onClick={() => set(newSlot())}>
              Reset slot
            </button>
          </div>
          <div className="simtools__row" role="group" aria-label="Role">
            <button className="subtab" aria-pressed={!support} onClick={() => setSupport(false)}>
              DPS
            </button>
            <button className="subtab" aria-pressed={support} onClick={() => setSupport(true)}>
              Support
            </button>
          </div>
        </section>
        <section>
          <h2>Spent</h2>
          <table className="simtools__spent">
            <thead>
              <tr>
                <th />
                <th>This slot</th>
                <th>All slots</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Infusions</th>
                <td>{nf.format(s.infusions)}</td>
                <td>{nf.format(total((x) => x.infusions))}</td>
              </tr>
              <tr>
                <th>Gold</th>
                <td>{nf.format(s.infusions * cost.gold)}</td>
                <td>{nf.format(total((x, t) => x.infusions * COST[t].gold))}</td>
              </tr>
              <tr>
                <th>Cores</th>
                <td>{nf.format(s.infusions * cost.cores)}</td>
                <td>{nf.format(total((x, t) => x.infusions * COST[t].cores))}</td>
              </tr>
              <tr>
                <th>Controllers</th>
                <td>{nf.format(s.transmutes)}</td>
                <td>{nf.format(total((x) => x.transmutes))}</td>
              </tr>
            </tbody>
          </table>
          <p className="muted small">{step ? `Phase ${s.phase} to ${s.phase + 1}: about ${averageInfusions(s.phase).toFixed(0)} infusions on average, ${(step.chance * 100).toFixed(1)}% to go up right away.` : "At the top phase you can still roll new lines."}</p>
        </section>
      </div>
      <p className="muted small">
        Effect amounts are the ones used by{" "}
        <a href="https://loadex.pages.dev/infusion/" target="_blank" rel="noopener noreferrer">
          LOADEX
        </a>
        , which works a few of them out. A grade without a number hasn't been seen yet. Whether Combat Power goes up or down is
        an estimate for an average DPS character.
      </p>
    </section>
  );
}
