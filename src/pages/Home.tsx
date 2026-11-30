import { RESET_SCHEDULE } from "../data/resets";
import { nextDailyReset, nextWeeklyReset, splitDuration } from "../lib/resets";
import { useNow } from "../lib/useNow";

const whenFmt = new Intl.DateTimeFormat(undefined, { weekday: "long", hour: "2-digit", minute: "2-digit" });

function Countdown(props: { label: string; next: Date; now: Date }) {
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
        <Countdown label="Daily reset" now={now} next={nextDailyReset(now, s)} />
        <Countdown label="Weekly reset" now={now} next={nextWeeklyReset(now, s)} />
      </div>
    </section>
  );
}
