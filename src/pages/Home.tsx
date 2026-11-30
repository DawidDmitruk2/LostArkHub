import { RESET_SCHEDULE } from "../data/resets";
import {
  DAY,
  WEEK,
  lastDailyReset,
  lastWeeklyReset,
  nextDailyReset,
  nextWeeklyReset,
  progress,
  splitDuration,
} from "../lib/resets";
import { useNow } from "../lib/useNow";

const whenFmt = new Intl.DateTimeFormat(undefined, { weekday: "long", hour: "2-digit", minute: "2-digit" });

function Ring({ pct }: { pct: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r={r} className="ring__track" />
      <circle cx="60" cy="60" r={r} className="ring__fill" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
    </svg>
  );
}

function Countdown(props: { label: string; next: Date; last: Date; period: number; now: Date }) {
  const pct = progress(props.now, props.last, props.period);
  const parts = splitDuration(props.next.getTime() - props.now.getTime());
  const units: [number, string][] = [
    [parts.days, "d"],
    [parts.hours, "h"],
    [parts.minutes, "m"],
    [parts.seconds, "s"],
  ];
  const shown = parts.days > 0 ? units : units.slice(1);

  return (
    <article className="countdown" aria-label={`${props.label} in ${shown.map(([v, u]) => `${v}${u}`).join(" ")}`}>
      <div className="countdown__ring">
        <Ring pct={pct} />
        <span className="countdown__pct">{Math.round(pct * 100)}%</span>
      </div>
      <div className="countdown__body">
        <p className="eyebrow">{props.label}</p>
        <p className="countdown__time" aria-hidden="true">
          {shown.map(([v, u]) => (
            <span key={u}>
              {String(v).padStart(2, "0")}
              <small>{u}</small>
            </span>
          ))}
        </p>
        <p className="muted small">{whenFmt.format(props.next)}</p>
      </div>
    </article>
  );
}

export function Home() {
  const now = useNow();
  const s = RESET_SCHEDULE;

  return (
    <section className="page page--home">
      <header className="page__head page__head--center">
        <h1>Reset timers</h1>
        <p className="muted">NA &amp; EU servers · shown in your local time</p>
      </header>
      <div className="countdowns">
        <Countdown label="Daily reset" now={now} last={lastDailyReset(now, s)} next={nextDailyReset(now, s)} period={DAY} />
        <Countdown label="Weekly reset" now={now} last={lastWeeklyReset(now, s)} next={nextWeeklyReset(now, s)} period={WEEK} />
      </div>
    </section>
  );
}
