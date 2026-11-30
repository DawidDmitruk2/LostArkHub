import { useEffect, useMemo, useState } from "react";
import { DAILY_TASKS, RESET_SCHEDULE, WEEKLY_TASKS, type Task } from "../data/resets";
import {
  DAY,
  WEEK,
  formatDuration,
  lastDailyReset,
  lastWeeklyReset,
  nextDailyReset,
  nextWeeklyReset,
  progress,
} from "../lib/resets";
import { load, save } from "../lib/storage";
import { useNow } from "../lib/useNow";

const localFmt = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZoneName: "short",
});

function TimerCard(props: { title: string; next: Date; last: Date; period: number; now: Date }) {
  const pct = progress(props.now, props.last, props.period);
  const remaining = props.next.getTime() - props.now.getTime();
  return (
    <article className="card timer">
      <header className="timer__head">
        <h3>{props.title}</h3>
        <span className="muted small">{localFmt.format(props.next)}</span>
      </header>
      <p className="timer__count" aria-live="off">
        {formatDuration(remaining)}
      </p>
      <div
        className="bar"
        role="progressbar"
        aria-label={`${props.title} progress`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct * 100)}
      >
        <div className="bar__fill" style={{ width: `${pct * 100}%` }} />
      </div>
    </article>
  );
}

interface Saved {
  period: number;
  done: string[];
}

/** Checklist scoped to one reset period. Remount it (via `key`) when the period changes. */
function Checklist(props: { title: string; storageKey: string; tasks: Task[]; periodStart: number }) {
  const { storageKey, periodStart } = props;
  const [done, setDone] = useState<string[]>(() => {
    const s = load<Saved | null>(storageKey, null);
    return s && s.period === periodStart ? s.done : [];
  });

  useEffect(() => save(storageKey, { period: periodStart, done } satisfies Saved), [storageKey, periodStart, done]);

  const toggle = (id: string) => setDone((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));

  return (
    <article className="card">
      <header className="timer__head">
        <h3>{props.title}</h3>
        <span className="muted small">
          {done.length}/{props.tasks.length}
        </span>
      </header>
      <ul className="checklist">
        {props.tasks.map((t) => (
          <li key={t.id}>
            <label className={done.includes(t.id) ? "is-done" : ""}>
              <input type="checkbox" checked={done.includes(t.id)} onChange={() => toggle(t.id)} />
              <span>
                {t.label}
                {t.note && <small className="muted"> · {t.note}</small>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function Timers() {
  const now = useNow();
  const s = RESET_SCHEDULE;
  const daily = useMemo(() => ({ last: lastDailyReset(now, s), next: nextDailyReset(now, s) }), [now, s]);
  const weekly = useMemo(() => ({ last: lastWeeklyReset(now, s), next: nextWeeklyReset(now, s) }), [now, s]);

  return (
    <section id="timers" className="section">
      <div className="section__head">
        <h2>Reset timers</h2>
        <p className="muted">
          NA East, NA West and EU Central reset daily at 10:00 UTC, with the weekly reset on Wednesday. Times are shown
          in your local timezone. Checklists clear themselves at each reset.
        </p>
      </div>
      <div className="grid grid--2">
        <TimerCard title="Daily reset" now={now} next={daily.next} last={daily.last} period={DAY} />
        <TimerCard title="Weekly reset" now={now} next={weekly.next} last={weekly.last} period={WEEK} />
        <Checklist key={daily.last.getTime()} title="Daily checklist" storageKey="lah.daily" tasks={DAILY_TASKS} periodStart={daily.last.getTime()} />
        <Checklist key={weekly.last.getTime()} title="Weekly checklist" storageKey="lah.weekly" tasks={WEEKLY_TASKS} periodStart={weekly.last.getTime()} />
      </div>
    </section>
  );
}
