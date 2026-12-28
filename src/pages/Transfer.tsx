import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import {
  CONVERSIONS,
  daysUntil,
  KEY_DATES_POST,
  MAXROLL_PART2,
  PART2_POST,
  REMOVED,
  SERVICES_POST,
  TASK_GROUPS,
  TRANSFER_POST,
  TRANSITION_MAINTENANCE,
  type Glyph,
  type Task,
} from "../data/transferChecklist";
import { ITEM_TRANSFER } from "../data/codex";
import { itemSegments } from "../lib/itemText";
import { useStored } from "../lib/store";

const GLYPHS: Record<Glyph, ReactNode> = {
  trophy: <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4v3h-4z" />,
  ticket: <path d="M4 7h16v3.5a1.5 1.5 0 0 0 0 3V17H4v-3.5a1.5 1.5 0 0 0 0-3zM14 7v10" />,
  gear: <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 11.5l2.2 2.2L15 10" />,
  tag: <path d="M4 5h7l9 9-6 6-10-9zM8 9h.01" />,
  mail: <path d="M4 6h16v12H4zM4 7l8 6 8-6" />,
  note: <path d="M6 4h9l4 4v12H6zM9 11h7M9 15h5M14.5 4v4.5H19" />,
  chat: <path d="M4 5h16v11h-9l-4 4v-4H4zM8 9.5h8M8 12.5h5" />,
  shield: <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM12 8v5M12 16h.01" />,
  calendar: <path d="M4 6h16v14H4zM4 10h16M8 4v4M16 4v4M9.5 13.5l5 4M14.5 13.5l-5 4" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7l-1.3 1.3M14 10a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.3-1.3" />,
  check: <path d="M6 4h12v16H6zM9 12.5l2 2 4-4.5" />,
  cart: <path d="M3 4h2.5l2.2 10.5h10.6L20.5 7H6.6M9.5 19.5h.01M17 19.5h.01" />,
};

/** Days left until the transition maintenance; rechecked hourly so an open tab rolls over at midnight. */
function MaintenanceCountdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 3_600_000);
    return () => clearInterval(t);
  }, []);
  const days = daysUntil(TRANSITION_MAINTENANCE, now);
  return (
    <div className="card xfer__countdown">
      <span className="xfer__days">
        {days > 0 ? (
          <>
            <strong>{days}</strong> {days === 1 ? "day" : "days"}
          </>
        ) : (
          <strong>Now</strong>
        )}
      </span>
      <span className="xfer__countdowntext">
        <span>{days > 0 ? "until the transfer maintenance" : "The transfer maintenance has started"}</span>
        <span className="small muted">
          Sunday, January 17 PT (Monday, January 18 UTC). Exact time not announced yet.{" "}
          <a href={KEY_DATES_POST} target="_blank" rel="noopener noreferrer">
            Official post ↗
          </a>
        </span>
      </span>
    </div>
  );
}

const itemIcon = (name: string) => `/items/${name}.webp`;

/** Text with item icons in front of item names. */
function ItemText({ text }: { text: string }) {
  return (
    <>
      {itemSegments(text).map((s, i) =>
        s.icon ? (
          <span key={i} className="mat">
            <img src={itemIcon(s.icon)} alt="" width="20" height="20" loading="lazy" />
            {s.text}
          </span>
        ) : (
          s.text
        ),
      )}
    </>
  );
}

function TaskIcon({ task }: { task: Task }) {
  if (task.icons)
    return (
      <span className={`xfer__icon ${task.icons.length > 1 ? "xfer__icon--many" : ""}`} aria-hidden="true">
        {task.icons.map((n) => (
          <img key={n} src={itemIcon(n)} alt="" />
        ))}
      </span>
    );
  return (
    <span className="xfer__icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {GLYPHS[task.glyph ?? "check"]}
      </svg>
    </span>
  );
}

const ALL_IDS = TASK_GROUPS.flatMap((g) => g.tasks.map((t) => t.id));
const cleanDone = (v: unknown) => (Array.isArray(v) ? ALL_IDS.filter((id) => v.includes(id)) : null);

/** Checklist of what to do before Part 2 and the move from Amazon to Smilegate. */
export function Transfer() {
  const [done, setDone] = useStored<string[]>("transfer", () => [], cleanDone);
  const toggle = (id: string) => setDone((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  return (
    <section className="page page--narrow xfer">
      <header className="page__head">
        <h1>Transfer checklist</h1>
        <p className="muted">What to do before Lost Ark Part 2 and the move from Amazon to Smilegate. Your ticks are saved on this device, and to your account when you're signed in.</p>
      </header>

      <MaintenanceCountdown />

      <div className="card xfer__progress">
        <div className="xfer__progresshead">
          <strong>
            {done.length} of {ALL_IDS.length} done
          </strong>
          {done.length > 0 && (
            <button type="button" className="btn btn--ghost" onClick={() => window.confirm("Untick everything?") && setDone([])}>
              Reset
            </button>
          )}
        </div>
        <progress className="xfer__bar" value={done.length} max={ALL_IDS.length} aria-label="Checklist progress" />
        <p className="small muted">Part 2 is applied in the same maintenance as the transfer, so finish everything above the "After the transfer" list before January 17 PT. Undoing an opt-out (January 11) and shopping (January 13) end sooner.</p>
      </div>

      {TASK_GROUPS.map((g) => (
        <section key={g.id} className="xfer__group" aria-labelledby={`xfer-${g.id}`}>
          <header className="xfer__grouphead">
            <div>
              <h2 id={`xfer-${g.id}`}>{g.title}</h2>
              <p className="small muted">{g.when}</p>
            </div>
            <span className="xfer__count">
              {g.tasks.filter((t) => done.includes(t.id)).length}/{g.tasks.length}
            </span>
          </header>
          <ul className="xfer__list">
            {g.tasks.map((t) => {
              const on = done.includes(t.id);
              return (
                <li key={t.id} className={`card xfer__task ${on ? "is-done" : ""}`}>
                  <label className="xfer__label">
                    <input type="checkbox" checked={on} onChange={() => toggle(t.id)} aria-describedby={`xfer-${t.id}`} />
                    <TaskIcon task={t} />
                    <span className="xfer__title">
                      {t.title}
                      {t.tip && <span className="xfer__tip">Our tip</span>}
                    </span>
                  </label>
                  <p id={`xfer-${t.id}`} className="xfer__text">
                    <ItemText text={t.text} />
                    {t.link && (
                      <>
                        {" "}
                        <a href={t.link.url} target="_blank" rel="noopener noreferrer">
                          {t.link.label} ↗
                        </a>
                      </>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section className="xfer__group" aria-labelledby="xfer-auto">
        <header className="xfer__grouphead">
          <div>
            <h2 id="xfer-auto">Converted for you</h2>
            <p className="small muted">
              Handled automatically. Everything you get waits in <strong>Universal Storage</strong>, so check it on every character. Rates are from Korea's{" "}
              <a href={ITEM_TRANSFER} target="_blank" rel="noopener noreferrer">
                item lookup
              </a>{" "}
              and could differ here.
            </p>
          </div>
        </header>
        <dl className="card xfer__conv">
          {CONVERSIONS.map((c) => (
            <div key={c.from}>
              <dt>
                <ItemText text={c.from} />
              </dt>
              <dd>
                <ItemText text={c.to} />
                {c.note && <small className="muted">{c.note}</small>}
              </dd>
            </div>
          ))}
        </dl>
        <p className="small muted">Deleted with nothing in return, and nothing you can do about it: {REMOVED.join(", ")}.</p>
      </section>

      <footer className="xfer__sources">
        <p className="small muted">From the official posts. Details can still change before release.</p>
        <div className="chips">
          {[
            ["Part 2 changes (official)", PART2_POST],
            ["Transition key dates (official)", KEY_DATES_POST],
            ["Services and shop changes (official)", SERVICES_POST],
            ["Smilegate transfer (official)", TRANSFER_POST],
            ["Part 2 overhauls on Maxroll", MAXROLL_PART2],
            ["Item lookup", ITEM_TRANSFER],
          ].map(([label, url]) => (
            <a key={url} className="pill-link" href={url} target="_blank" rel="noopener noreferrer">
              {label} ↗
            </a>
          ))}
        </div>
      </footer>
    </section>
  );
}
