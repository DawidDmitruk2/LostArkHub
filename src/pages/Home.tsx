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
import { describeLog, logIdFromInput, logPageUrl, type LogEntry, type LogPlayer, type LogsPayload } from "../lib/logs";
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
const LOGS_CACHE_KEY = "lah:homeLogs:v4";
const NORMALIZED_KEY = "lah:normalizedParse";
const LOGS_CACHE_MS = 5 * 60_000;

/** The roster's 4 most recent clears from lostark.bible (null while loading, [] when there are none). */
function useRecentLogs(state: PlannerState): NamedLog[] | null {
  const region = state.region ?? "NA";
  const names = state.characters.map((c) => c.name).filter(Boolean).slice(0, 40);
  const key = `${region}:${names.join(",")}`;
  const [logs, setLogs] = useState<NamedLog[] | null>(null);

  useEffect(() => {
    if (names.length === 0) {
      setLogs([]);
      return;
    }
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

  return logs;
}

/** Percentile colour bands, as on lostark.bible. */
function pctTier(p: number): string {
  const v = Math.floor(p * 100);
  if (v >= 100) return "gold";
  if (v >= 99) return "pink";
  if (v >= 95) return "orange";
  if (v >= 75) return "purple";
  if (v >= 50) return "blue";
  if (v >= 25) return "green";
  return "gray";
}

const fmtDuration = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const diffClass = (d: string) => (/nightmare/i.test(d) ? "nightmare" : /hard|extreme|level/i.test(d) ? "hard" : "normal");

const SAVED_LOGS_MAX = 50;
const logKey = (l: NamedLog) => l.id ?? `${l.name}:${l.timestamp}:${l.boss}`;

function loadSavedLogs(v: unknown): NamedLog[] | null {
  if (!Array.isArray(v)) return null;
  return v.filter((l): l is NamedLog => !!l && typeof l === "object" && typeof l.boss === "string" && typeof l.name === "string" && typeof l.timestamp === "number");
}

/** Logs the user bookmarked, newest clear first; synced to the account like the planner. */
function useSavedLogs() {
  const [saved, setSaved] = useStored<NamedLog[]>("savedLogs", () => [], loadSavedLogs);
  const keys = new Set(saved.map(logKey));
  const toggle = (log: NamedLog) =>
    setSaved((prev) => {
      const k = logKey(log);
      if (prev.some((l) => logKey(l) === k)) return prev.filter((l) => logKey(l) !== k);
      return [...prev, log].sort((x, y) => y.timestamp - x.timestamp).slice(0, SAVED_LOGS_MAX);
    });
  return { saved, isSaved: (l: NamedLog) => keys.has(logKey(l)), toggle };
}

function useNormalizedSetting() {
  const [normalized, setNormalized] = useState(() => {
    try {
      return localStorage.getItem(NORMALIZED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const set = (v: boolean) => {
    setNormalized(v);
    try {
      localStorage.setItem(NORMALIZED_KEY, v ? "1" : "0");
    } catch {
      /* storage disabled */
    }
  };
  return [normalized, set] as const;
}

function SaveIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d="M6 3.5h12v17l-6-4.2-6 4.2z" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function LogTable(props: {
  logs: NamedLog[];
  now: Date;
  normalized: boolean;
  isSaved: (l: NamedLog) => boolean;
  onToggleSave: (l: NamedLog) => void;
  scroll?: boolean;
}) {
  const { logs, now, normalized } = props;
  return (
    <div className={`homelogs__table${props.scroll ? " homelogs__table--scroll" : ""}`} role="table">
      <div className="homelogs__row homelogs__row--head" role="row">
        <span role="columnheader">Encounter</span>
        <span role="columnheader" className="homelogs__num">
          {normalized ? "Norm. %" : "Percentile"}
        </span>
        <span role="columnheader" className="homelogs__num">Performance</span>
        <span role="columnheader" className="homelogs__num homelogs__dur">Duration</span>
        <span role="columnheader" className="homelogs__num">Cleared</span>
        <span role="columnheader" aria-label="Save" />
      </div>
      {logs.map((l) => {
        const { raid, gate } = describeLog(l);
        const supportPerf = l.support && l.buffs?.length;
        // Like lostark.bible: supports have no normalized percentile, so they keep the normal one.
        const parse = normalized && !l.support ? l.normalizedPercentile : l.percentile;
        const saved = props.isSaved(l);
        return (
          <div key={logKey(l)} className="homelogs__row" role="row">
            <span role="cell" className="homelogs__enc">
              <span className="homelogs__tags">
                {l.difficulty && <span className={`homelogs__tag homelogs__tag--${diffClass(l.difficulty)}`}>{l.difficulty}</span>}
                {gate && <span className="homelogs__tag">Gate {gate}</span>}
              </span>
              {l.id ? (
                <a className="homelogs__title homelogs__link" href={logPageUrl(l.id)} target="_blank" rel="noopener noreferrer" title="Open this log on lostark.bible">
                  {l.name} · {raid}
                </a>
              ) : (
                <span className="homelogs__title">
                  {l.name} · {raid}
                </span>
              )}
            </span>
            <span role="cell" className="homelogs__num">
              {parse !== undefined && <span className={`homelogs__pct homelogs__pct--${pctTier(parse)}`}>{Math.floor(parse * 100)}</span>}
            </span>
            <span role="cell" className="homelogs__num homelogs__perf" title={supportPerf ? BUFF_LABELS.join(" · ") : undefined}>
              {supportPerf
                ? l.buffs!.slice(0, BUFF_LABELS.length).map((v, i) => (
                    <span key={i}>
                      <small>{BUFF_LABELS[i]}</small> {pct(v)}
                    </span>
                  ))
                : l.dps !== undefined
                  ? compactFmt.format(l.dps)
                  : "–"}
            </span>
            <span role="cell" className="homelogs__num homelogs__dur">
              {l.duration ? fmtDuration(l.duration) : ""}
            </span>
            <span role="cell" className="homelogs__num">
              {clearedAt(l.timestamp, now)}
            </span>
            <span role="cell" className="homelogs__savecell">
              <button
                type="button"
                className={`homelogs__save${saved ? " is-saved" : ""}`}
                aria-pressed={saved}
                aria-label={saved ? "Remove from saved logs" : "Save this log"}
                title={saved ? "Remove from saved logs" : "Save this log"}
                onClick={() => props.onToggleSave(l)}
              >
                <SaveIcon filled={saved} />
              </button>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** "Paste a log link" box: looks the log up and saves the roster character's line (or asks whose to save). */
function PasteLog(props: { region: string; rosterNames: string[]; onSave: (l: NamedLog) => void; isSaved: (l: NamedLog) => boolean }) {
  const { rosterNames, onSave, isSaved } = props;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [choices, setChoices] = useState<LogPlayer[] | null>(null);

  const save = (p: LogPlayer) => {
    const { className: _cls, ...log } = p;
    if (isSaved(log)) setMsg("Already saved.");
    else {
      onSave(log);
      setMsg(null);
    }
    setChoices(null);
    setText("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChoices(null);
    const id = logIdFromInput(text);
    if (!id) return setMsg("Paste a lostark.bible log link, like lostark.bible/logs/AbC123x.");
    setBusy(true);
    setMsg(null);
    try {
      const q = new URLSearchParams({ id, region: props.region, names: rosterNames.slice(0, 40).join(",") });
      const res = await fetch(`/api/log?${q}`);
      const body = (await res.json()) as { players: LogPlayer[] } | { error: string };
      if (!res.ok || "error" in body) throw new Error("error" in body ? body.error : `Lookup failed (${res.status})`);
      if (body.players.length === 0) throw new Error("No players in that log.");
      const mine = body.players.filter((p) => rosterNames.some((n) => n.toLowerCase() === p.name.toLowerCase()));
      if (mine.length === 1) save(mine[0]);
      else if (body.players.length === 1) save(body.players[0]);
      else setChoices(mine.length > 1 ? mine : body.players);
    } catch (err) {
      // fetch() itself failing (TypeError) means the request never got an answer.
      setMsg(err instanceof TypeError ? "Couldn't reach the server. Try again in a moment." : err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pastelog">
      <form className="pastelog__form" onSubmit={submit}>
        <input
          type="text"
          inputMode="url"
          placeholder="Paste a lostark.bible log link"
          aria-label="lostark.bible log link"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
        />
        <button type="submit" disabled={busy || !text.trim()}>
          {busy ? "…" : "Save"}
        </button>
      </form>
      {choices && (
        <p className="pastelog__choices">
          <span>Whose clear?</span>
          {choices.map((p) => (
            <button key={p.name} type="button" onClick={() => save(p)}>
              {p.name}
              {p.className ? <small> {p.className}</small> : null}
            </button>
          ))}
        </p>
      )}
      {msg && <p className="pastelog__msg">{msg}</p>}
    </div>
  );
}

function RecentLogs(props: { logs: NamedLog[] | null; saved: ReturnType<typeof useSavedLogs>; region: string; rosterNames: string[]; now: Date }) {
  const { logs, saved, now } = props;
  const [normalized, setNormalized] = useNormalizedSetting();
  if (props.rosterNames.length === 0 && saved.saved.length === 0) return null;
  const table = { now, normalized, isSaved: saved.isSaved, onToggleSave: saved.toggle };
  return (
    <section id="recent-clears" className="homelogs" aria-label="Recent clears">
      <div className="homelogs__head">
        <h2 className="eyebrow">Recent clears</h2>
        <div className="homelogs__switch" role="group" aria-label="Percentile">
          <button type="button" aria-pressed={!normalized} onClick={() => setNormalized(false)}>
            Bracketed
          </button>
          <button
            type="button"
            aria-pressed={normalized}
            onClick={() => setNormalized(true)}
            title="Normalized for party buffs (DPS only; supports keep their normal percentile)"
          >
            Normalized
          </button>
        </div>
      </div>
      {!logs ? <p className="muted small">Loading…</p> : logs.length > 0 ? <LogTable logs={logs} {...table} /> : <p className="muted small">No recent clears.</p>}
      <div className="homelogs__head homelogs__subhead">
        <h2 className="eyebrow">Saved logs</h2>
        <PasteLog region={props.region} rosterNames={props.rosterNames} onSave={saved.toggle} isSaved={saved.isSaved} />
      </div>
      {saved.saved.length > 0 && <LogTable logs={saved.saved} scroll {...table} />}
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
  const logs = useRecentLogs(state);
  const saved = useSavedLogs();
  const rosterNames = state.characters.map((c) => c.name);
  const showLogs = rosterNames.length > 0 || saved.saved.length > 0;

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
        {showLogs && (
          <a
            href="#recent-clears"
            className="home__scrollhint"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById("recent-clears")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            Recent clears
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M12 5v14m-6-6 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
        )}
      </div>
      <RecentLogs logs={logs} saved={saved} region={state.region ?? "NA"} rosterNames={rosterNames} now={now} />
    </section>
  );
}
