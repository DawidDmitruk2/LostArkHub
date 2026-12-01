import { CoinIcon, CombatPowerValue, GoldRatio, goldTotal } from "../components/Gold";
import { raidById } from "../data/plannerRaids";
import { RESET_SCHEDULE } from "../data/resets";
import { characterGold, defaultState, loadPlanner, progressKey, rollover, rosterGold, type PlannerState } from "../lib/planner";
import { lastDailyReset, lastWeeklyReset, nextDailyReset, nextWeeklyReset, splitDuration } from "../lib/resets";
import { useAuth } from "../lib/auth";
import { linkHandler } from "../lib/router";
import { useStored } from "../lib/store";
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

const periodsAt = (d: Date) => ({ daily: lastDailyReset(d, RESET_SCHEDULE).getTime(), weekly: lastWeeklyReset(d, RESET_SCHEDULE).getTime() });

/** A compact view of the planner roster: who's done, combat power and gold this week. */
function RosterSummary({ now }: { now: Date }) {
  const periods = periodsAt(now);
  const [state] = useStored<PlannerState>(
    "planner",
    () => defaultState(periods),
    (v) => {
      const s = loadPlanner(v);
      return s ? rollover(s, periods) : null;
    },
  );
  const chars = state.characters;
  if (chars.length === 0) {
    return (
      <section className="homeroster card">
        <p className="muted small">
          No roster yet.{" "}
          <a href="/planner" onClick={linkHandler("/planner")}>
            Add your characters in the planner
          </a>{" "}
          to see their weekly raids and gold here.
        </p>
      </section>
    );
  }
  const total = rosterGold(state);
  return (
    <section className="homeroster card" aria-label="Your roster">
      <header className="homeroster__head">
        <h2>Your roster</h2>
        <span className="homeroster__gold small">
          <CoinIcon />
          <GoldRatio gained={goldTotal(total.gained)} available={goldTotal(total.available)} />
        </span>
        <a href="/planner" onClick={linkHandler("/planner")} className="pill-link">
          Planner →
        </a>
      </header>
      <ul className="homeroster__list">
        {chars.map((c) => {
          const raids = c.raids.filter((r) => raidById(r.raidId));
          const cleared = raids.filter((r) => (state.done[progressKey(c.id, r.raidId)]?.length ?? 0) >= (raidById(r.raidId)?.gates ?? 1)).length;
          const g = characterGold(state, c);
          const done = raids.length > 0 && cleared === raids.length;
          return (
            <li key={c.id} className={done ? "is-done" : ""}>
              <span className="homeroster__name">{c.name}</span>
              <span className="homeroster__info muted small">{[c.className, c.ilvl].filter(Boolean).join(" · ")}</span>
              {c.combatPower ? <CombatPowerValue cp={c.combatPower} /> : <span />}
              <span className="homeroster__raids small" title="Raids cleared this week">
                {cleared}/{raids.length}
              </span>
              <span className="homeroster__cgold small">
                {goldTotal(g.available) > 0 && <GoldRatio gained={goldTotal(g.gained)} available={goldTotal(g.available)} />}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Home() {
  const now = useNow();
  const { user } = useAuth();
  const s = RESET_SCHEDULE;

  return (
    <section className="page page--home">
      <header className="page__head page__head--center home__welcome">
        <h1>{user?.name ? `Welcome back, ${user.name.split(" ")[0]}!` : "Welcome to Lost Ark Hub"}</h1>
        <p className="muted">Reset timers, your weekly raids and gold, raid guides and the latest news, all in one place.</p>
      </header>
      <p className="home__timers small muted">Reset timers · NA &amp; EU · your local time</p>
      <div className="countdowns">
        <Countdown label="Daily reset" now={now} next={nextDailyReset(now, s)} />
        <Countdown label="Weekly reset" now={now} next={nextWeeklyReset(now, s)} />
      </div>
      <RosterSummary now={now} />
    </section>
  );
}
