import { useEffect, useState } from "react";
import { CoinIcon, CombatPowerValue, GoldRatio, goldTotal } from "../components/Gold";
import { raidById } from "../data/plannerRaids";
import { RESET_SCHEDULE } from "../data/resets";
import { characterGold, combatPowerFor, defaultState, loadPlanner, progressKey, rollover, rosterGold, type PlannerState } from "../lib/planner";
import { lastDailyReset, lastWeeklyReset, nextDailyReset, nextWeeklyReset, splitDuration } from "../lib/resets";
import { linkHandler } from "../lib/router";
import { useStored } from "../lib/store";
import { useNow } from "../lib/useNow";
import { characterPageUrl } from "../lib/roster";
import { describeLog, type LogEntry, type LogsPayload } from "../lib/logs";
import { STATUS_REGIONS, type RegionStatus, type ServerStatusPayload, type StatusRegion } from "../lib/serverStatus";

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

function usePlanner(now: Date): PlannerState {
  const periods = periodsAt(now);
  const [state] = useStored<PlannerState>(
    "planner",
    () => defaultState(periods),
    (v) => {
      const s = loadPlanner(v);
      return s ? rollover(s, periods) : null;
    },
  );
  return state;
}

const STATUS_LABEL: Record<RegionStatus, string> = { online: "Online", maintenance: "Maintenance", offline: "Offline" };

/** NA / CE server status from the official site, refreshed every minute. */
function ServerStatus() {
  const [regions, setRegions] = useState<ServerStatusPayload["regions"] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/status");
        const body = (await res.json()) as ServerStatusPayload | { error: string };
        if (alive && res.ok && !("error" in body)) setRegions(body.regions);
      } catch {
        /* keep the last known status */
      }
    };
    void load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <a
      className="serverstatus"
      href="https://www.playlostark.com/en-gb/support/server-status"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Server status: ${STATUS_REGIONS.map((r) => `${r} ${regions ? STATUS_LABEL[regions[r]] : "checking"}`).join(", ")}`}
    >
      {STATUS_REGIONS.map((r: StatusRegion) => {
        const st = regions?.[r];
        return (
          <span key={r} className="serverstatus__item" title={st ? `${r} servers: ${STATUS_LABEL[st]}` : `${r} servers: checking…`}>
            {r}
            {st === "maintenance" ? (
              <svg className="serverstatus__wrench" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <path
                  d="M21.7 6.3a6 6 0 0 1-8 7.1l-7.5 7.5a2.1 2.1 0 0 1-3-3l7.5-7.5a6 6 0 0 1 7.1-8l-3.6 3.6.6 2.8 2.8.6z"
                  fill="currentColor"
                />
              </svg>
            ) : (
              <span className={`serverstatus__dot serverstatus__dot--${st ?? "unknown"}`} aria-hidden="true" />
            )}
          </span>
        );
      })}
    </a>
  );
}

const compactFmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const dateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

function clearedAt(ts: number, now: Date): string {
  const d = new Date(ts);
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  const day = days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? dayFmt.format(d) : dateFmt.format(d);
  return `${day} ${timeFmt.format(d)}`;
}

const BUFF_LABELS = ["AP", "Brand", "Identity", "T"];
const pct = (v: number) => `${Math.round(v * 100)}%`;

type NamedLog = LogEntry & { name: string };
const LOGS_CACHE_KEY = "lah:homeLogs";
const LOGS_CACHE_MS = 5 * 60_000;

/** The roster's 4 most recent clears from lostark.bible, kept quiet at the bottom of the page. */
function RecentLogs({ state, now }: { state: PlannerState; now: Date }) {
  const region = state.region ?? "NA";
  const names = state.characters.map((c) => c.name).filter(Boolean).slice(0, 40);
  const key = `${region}:${names.join(",")}`;
  const [logs, setLogs] = useState<NamedLog[] | null>(null);

  useEffect(() => {
    if (names.length === 0) return;
    let alive = true;
    try {
      const cached = JSON.parse(sessionStorage.getItem(LOGS_CACHE_KEY) ?? "null") as { key: string; at: number; logs: NamedLog[] } | null;
      if (cached && cached.key === key && Date.now() - cached.at < LOGS_CACHE_MS) {
        setLogs(cached.logs);
        return;
      }
    } catch {
      /* ignore a broken cache */
    }
    (async () => {
      try {
        const res = await fetch(`/api/logs?region=${region}&names=${encodeURIComponent(names.join(","))}`);
        const body = (await res.json()) as LogsPayload | { error: string };
        if (!res.ok || "error" in body) throw new Error();
        const all = Object.entries(body.results).flatMap(([name, r]) => ("logs" in r ? r.logs.map((l) => ({ ...l, name })) : []));
        const latest = all.sort((a, b) => b.timestamp - a.timestamp).slice(0, 4);
        try {
          sessionStorage.setItem(LOGS_CACHE_KEY, JSON.stringify({ key, at: Date.now(), logs: latest }));
        } catch {
          /* storage full or disabled */
        }
        if (alive) setLogs(latest);
      } catch {
        if (alive) setLogs([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [key]);

  if (names.length === 0 || (logs && logs.length === 0)) return null;

  return (
    <section className="homelogs" aria-label="Latest clears">
      <h2 className="eyebrow">Latest clears</h2>
      {!logs ? (
        <p className="muted small">Loading…</p>
      ) : (
        <ul className="homelogs__list">
          {logs.map((l) => {
            const { raid, gate } = describeLog(l);
            const perf =
              l.support && l.buffs?.length
                ? l.buffs
                    .slice(0, BUFF_LABELS.length)
                    .map((v, i) => `${BUFF_LABELS[i]} ${pct(v)}`)
                    .join(" · ")
                : l.dps !== undefined
                  ? `${compactFmt.format(l.dps)} DPS`
                  : null;
            const details = [gate ? `Gate ${gate}` : null, l.name, perf, clearedAt(l.timestamp, now)].filter(Boolean);
            return (
              <li key={`${l.name}:${l.timestamp}:${l.boss}`} className="homelogs__item">
                <p className="homelogs__raid">
                  {raid}
                  {l.difficulty && <span className="homelogs__diff"> {l.difficulty}</span>}
                </p>
                <p className="homelogs__meta">{details.join(" · ")}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** A compact view of the planner roster: who's done, combat power and gold this week. */
function RosterSummary({ state }: { state: PlannerState }) {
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
              <a
                className="homeroster__name charname"
                href={characterPageUrl(state.region ?? "NA", c.name)}
                target="_blank"
                rel="noopener noreferrer"
                title={`Open ${c.name} on lostark.bible`}
              >
                {c.name}
              </a>
              <span className="homeroster__info muted small">{[c.className, c.ilvl].filter(Boolean).join(" · ")}</span>
              {(() => {
                // Combat power for the role this character plays (support characters show their support score).
                const cp = combatPowerFor(c);
                return cp ? <CombatPowerValue cp={cp} /> : <span />;
              })()}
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
  const s = RESET_SCHEDULE;
  const state = usePlanner(now);

  return (
    <section className="page page--home">
      <div className="home__hero">
        <ServerStatus />
        <header className="page__head page__head--center">
          <h1>Reset timers</h1>
          <p className="muted">NA &amp; EU servers · shown in your local time</p>
        </header>
        <div className="countdowns">
          <Countdown label="Daily reset" now={now} next={nextDailyReset(now, s)} />
          <Countdown label="Weekly reset" now={now} next={nextWeeklyReset(now, s)} />
        </div>
        <RosterSummary state={state} />
      </div>
      <RecentLogs state={state} now={now} />
    </section>
  );
}
