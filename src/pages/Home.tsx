import { useEffect, useState } from "react";
import { KR_YOUTUBE_STREAMS, findLoaonVideo, type FeedPayload, type Video } from "../lib/feeds";
import { CoinIcon, CombatPowerValue, GoldRatio, goldTotal } from "../components/Gold";
import { raidById } from "../data/plannerRaids";
import { RESET_SCHEDULE } from "../data/resets";
import { applyClears, characterGold, combatPowerFor, defaultState, loadPlanner, progressKey, raidsLeft, regionOf, rollover, rosterGold, type PlannerState } from "../lib/planner";
import { lastDailyReset, lastWeeklyReset, nextDailyReset, nextWeeklyReset, splitDuration, todaysEvents, nextSpawn, WORLD_EVENTS } from "../lib/resets";
import { linkHandler } from "../lib/router";
import { useStored } from "../lib/store";
import { useNow } from "../lib/useNow";
import { characterPageUrl } from "../lib/roster";
import { useRosterRefresh } from "../lib/rosterRefresh";
import { LOG_SYNC_KEY, fetchCharacterLogs, isPartial, latestAcross, latestLogsByName, logPageUrl, raidGateLabel, rosterClears,type NamedLog } from "../lib/logs";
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

/** LOA ON Winter 2026: KINTEX, Korea, and livestreamed; the show starts at 16:00 KST. */
const LOAON = { name: "LOA ON Winter 2026", start: Date.parse("2026-12-19T16:00:00+09:00"), liveFor: 6 * 3_600_000, vodFor: 30 * 86_400_000 };

/** The LOA ON broadcast on the official channel, once the show is over; falls back to the channel's livestreams page. */
function useLoaonVod(over: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!over) return;
    let alive = true;
    (async () => {
      let found: string | null = null;
      try {
        const res = await fetch("/api/streams", { signal: AbortSignal.timeout(15_000) });
        const body = (await res.json()) as FeedPayload<Video> | { error: string };
        if (res.ok && !("error" in body)) found = findLoaonVideo(body.items, LOAON.start);
      } catch {
        /* fall back to the channel */
      }
      if (alive) setUrl(found ?? KR_YOUTUBE_STREAMS);
    })();
    return () => {
      alive = false;
    };
  }, [over]);
  return url;
}

/** A small countdown pill to the next LOA ON; says it's live during the show, then links the VOD for a month. */
function EventCountdown({ now }: { now: Date }) {
  const left = LOAON.start - now.getTime();
  const over = left < -LOAON.liveFor;
  const vod = useLoaonVod(over);
  if (left < -LOAON.vodFor) return null;
  if (over) {
    return (
      <p className="eventtimer">
        <span className="eventtimer__name">{LOAON.name}</span>
        {vod ? (
          <a className="eventtimer__vod" href={vod} target="_blank" rel="noopener noreferrer">
            Watch VOD
          </a>
        ) : (
          <span className="eventtimer__time muted">…</span>
        )}
      </p>
    );
  }
  const when = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(LOAON.start);
  if (left <= 0) {
    return (
      <p className="eventtimer eventtimer--live" title={`Started ${when}`}>
        <span className="eventtimer__dot" aria-hidden="true" />
        {LOAON.name} is live
      </p>
    );
  }
  const p = splitDuration(left);
  const parts = [p.days > 0 && `${p.days}d`, `${String(p.hours).padStart(2, "0")}h`, `${String(p.minutes).padStart(2, "0")}m`, `${String(p.seconds).padStart(2, "0")}s`].filter(Boolean);
  return (
    <p className="eventtimer" title={`${when} (your local time)`}>
      <span className="eventtimer__name">{LOAON.name}</span>
      <span className="eventtimer__time">{parts.join(" ")}</span>
    </p>
  );
}

const periodsAt = (d: Date) => ({ daily: lastDailyReset(d, RESET_SCHEDULE).getTime(), weekly: lastWeeklyReset(d, RESET_SCHEDULE).getTime() });

function usePlanner(now: Date) {
  const periods = periodsAt(now);
  const [state, setState] = useStored<PlannerState>(
    "planner",
    () => defaultState(periods),
    (v) => {
      const s = loadPlanner(v);
      return s ? rollover(s, periods) : null;
    },
  );
  return [state, setState] as const;
}

const spawnFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });

/** "12m 05s", "3h 12m", "1d 04h". */
function shortLeft(ms: number): string {
  const p = splitDuration(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (p.days > 0) return `${p.days}d ${pad(p.hours)}h`;
  if (p.hours > 0) return `${p.hours}h ${pad(p.minutes)}m`;
  return `${p.minutes}m ${pad(p.seconds)}s`;
}

/**
 * Which hourly world events (Chaos Gate / Field Boss) are on today, top left of the home page.
 * Hover (or tap) expands it downward with the time to each event's next spawn.
 */
function TodayEvents({ now }: { now: Date }) {
  const events = todaysEvents(now, RESET_SCHEDULE);
  const head = (
    <>
      <span className="muted">Today:</span> <span className={events.length ? "todayevents__what" : "muted"}>{events.length ? events.join(" + ") : "No Chaos Gate or Field Boss"}</span>
    </>
  );
  // Today's events, or (on an empty day) when each one is back.
  const shown = events.length ? events : WORLD_EVENTS;
  return (
    <div className="todayevents">
      {/* Invisible copy that holds the pill's collapsed size in the layout, so expanding it never pushes the page down. */}
      <p className="todayevents__head todayevents__sizer" aria-hidden="true">
        {head}
      </p>
      <div className="todayevents__box" tabIndex={0}>
        <p className="todayevents__head">{head}</p>
        <div className="todayevents__more">
          <ul className="todayevents__list">
            {shown.map((e) => {
              const at = nextSpawn(now, e, RESET_SCHEDULE);
              return (
                <li key={e}>
                  <span>{e}</span>
                  <span className="todayevents__left" title={spawnFmt.format(at)}>
                    {events.length ? "in " : `${spawnFmt.format(at)} · `}
                    {shortLeft(at.getTime() - now.getTime())}
                  </span>
                </li>
              );
            })}
            <li className="todayevents__note muted">Spawns every hour on the hour</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<RegionStatus, string> = { online: "Online", maintenance: "Maintenance", offline: "Offline" };

const fetchStatus = async (): Promise<ServerStatusPayload> => {
  const res = await fetch("/api/status");
  const body = (await res.json()) as ServerStatusPayload | { error: string };
  if (!res.ok || "error" in body) throw new Error("status unavailable");
  return body;
};

// Landing on the home page: ask for the server status as soon as the code loads, not after the first render.
let earlyStatus: Promise<ServerStatusPayload> | null =
  typeof window !== "undefined" && window.location.pathname === "/" ? fetchStatus() : null;
earlyStatus?.catch(() => {});

/** NA / CE server status from the official site, refreshed every minute. */
function ServerStatus() {
  const [regions, setRegions] = useState<ServerStatusPayload["regions"] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async (first?: Promise<ServerStatusPayload> | null) => {
      try {
        const body = await (first ?? fetchStatus());
        if (alive) setRegions(body.regions);
      } catch {
        /* keep the last known status */
      }
    };
    void load(earlyStatus);
    earlyStatus = null;
    const id = setInterval(() => void load(), 60_000);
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
const exactFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** "just now", "5 minutes ago", "3 hours ago", "6 days ago", "2 months ago". */
function timeAgo(ts: number, now: Date): string {
  const mins = Math.max(0, Math.floor((now.getTime() - ts) / 60_000));
  const unit = (n: number, u: string) => `${n} ${u}${n === 1 ? "" : "s"} ago`;
  if (mins < 1) return "just now";
  if (mins < 60) return unit(mins, "minute");
  const hours = Math.floor(mins / 60);
  if (hours < 24) return unit(hours, "hour");
  const days = Math.floor(hours / 24);
  if (days < 30) return unit(days, "day");
  const months = Math.floor(days / 30);
  if (months < 12) return unit(months, "month");
  return unit(Math.floor(days / 365), "year");
}

const BUFF_LABELS = ["AP", "Brand", "Identity", "T"];
const pct = (v: number) => `${Math.round(v * 100)}%`;

const LOGS_CACHE_KEY = "lah:homeLogs:v7";
const RECENT_LOGS = 10;
const NORMALIZED_KEY = "lah:normalizedParse";
const LOGS_CACHE_MS = 5 * 60_000;
/** Whether this page load has fetched the logs yet: a refresh (a new page load) always asks lostark.bible again. */
let logsFetchedThisLoad = false;

type LogsByName = Record<string, NamedLog[]>;

/**
 * Each roster character's 10 most recent clears from lostark.bible, newest first
 * (null while loading, {} when there are none). Kept for the session for 5 minutes.
 */
type RecentLogsState = { logs: LogsByName | null; error: string | null; retry: () => void };

function useRecentLogs(state: PlannerState, setState: ReturnType<typeof usePlanner>[1]): RecentLogsState {
  const chars = state.characters
    .filter((c) => c.name)
    .slice(0, 40)
    .map((c) => ({ name: c.name, region: regionOf(state, c) }));
  const key = chars.map((c) => `${c.region}:${c.name}`).join(",");
  const [logs, setLogs] = useState<LogsByName | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    if (chars.length === 0) {
      setLogs({});
      return;
    }
    let alive = true;
    try {
      const cached = JSON.parse(sessionStorage.getItem(LOGS_CACHE_KEY) ?? "null") as { key: string; at: number; logs: LogsByName } | null;
      if (logsFetchedThisLoad && attempt === 0 && cached && cached.key === key && Date.now() - cached.at < LOGS_CACHE_MS) {
        setLogs(cached.logs);
        return;
      }
    } catch {
      /* ignore a broken cache */
    }
    setLogs(null);
    // The first fetch of a page load (or a retry) skips the browser's cached copy too, so a fresh clear shows up on refresh.
    const fresh = !logsFetchedThisLoad || attempt > 0;
    logsFetchedThisLoad = true;
    (async () => {
      try {
        const results = await fetchCharacterLogs(chars, fresh);
        if (!alive) return;
        // Tick off gates cleared since the weekly reset, as the planner's log sync does.
        const since = lastWeeklyReset(new Date(), RESET_SCHEDULE).getTime();
        setState((s) => {
          const { clears, modes } = rosterClears(s, results, since);
          return applyClears(s, clears, modes).state;
        });
        try {
          sessionStorage.setItem(LOG_SYNC_KEY, String(Date.now()));
        } catch {
          /* storage disabled */
        }
        const latest: LogsByName = latestLogsByName(results, RECENT_LOGS);
        // Don't keep a result where lostark.bible timed out for someone: the next visit should ask again.
        try {
          if (isPartial(results)) sessionStorage.removeItem(LOGS_CACHE_KEY);
          else sessionStorage.setItem(LOGS_CACHE_KEY, JSON.stringify({ key, at: Date.now(), logs: latest }));
        } catch {
          /* storage full or disabled */
        }
        setLogs(latest);
      } catch (err) {
        if (!alive) return;
        setLogs({});
        setError(err instanceof Error ? err.message : "Couldn't load recent clears.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [key, attempt]);

  return { logs, error, retry: () => setAttempt((n) => n + 1) };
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
        const raidGate = raidGateLabel(l);
        const supportPerf = l.support && l.buffs?.length;
        // Like lostark.bible: supports have no normalized percentile, so they keep the normal one.
        const parse = normalized && !l.support ? l.normalizedPercentile : l.percentile;
        const saved = props.isSaved(l);
        return (
          <div key={logKey(l)} className="homelogs__row" role="row">
            <span role="cell" className="homelogs__enc">
              <span className="homelogs__tags">
                {l.difficulty && <span className={`homelogs__tag homelogs__tag--${diffClass(l.difficulty)}`}>{l.difficulty}</span>}
                {raidGate && <span className="homelogs__tag">{raidGate}</span>}
              </span>
              {l.id ? (
                <a className="homelogs__title homelogs__link" href={logPageUrl(l.id)} target="_blank" rel="noopener noreferrer" title="Open this log on lostark.bible">
                  {l.name} · {l.boss}
                </a>
              ) : (
                <span className="homelogs__title">
                  {l.name} · {l.boss}
                </span>
              )}
            </span>
            <span role="cell" className="homelogs__num">
              {parse !== undefined && <span className={`homelogs__pct homelogs__pct--${pctTier(parse)}`}>{Math.floor(parse * 100)}</span>}
            </span>
            <span role="cell" className="homelogs__num homelogs__perf" title={supportPerf ? BUFF_LABELS.join(" · ") : undefined}>
              {l.dead && (
                <span className="homelogs__dead" title="Dead" role="img" aria-label="Died">
                  💀
                </span>
              )}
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
            <span role="cell" className="homelogs__num" title={exactFmt.format(l.timestamp)}>
              {timeAgo(l.timestamp, now)}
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

function RecentLogs(props: { logs: LogsByName | null; error: string | null; onRetry: () => void; saved: ReturnType<typeof useSavedLogs>; rosterNames: string[]; now: Date }) {
  const { saved, now } = props;
  const [normalized, setNormalized] = useNormalizedSetting();
  const [selected, setSelected] = useState<string | null>(null);
  const byName = props.logs;
  // Roster order, matching names case-insensitively (lostark.bible may return different capitalisation).
  const findLogs = (name: string) => (byName ? (byName[name] ?? Object.entries(byName).find(([n]) => n.toLowerCase() === name.toLowerCase())?.[1] ?? []) : []);
  const shown = !byName
    ? null
    : selected
      ? findLogs(selected)
      : latestAcross(byName, RECENT_LOGS);
  if (props.rosterNames.length === 0 && saved.saved.length === 0) return null;
  const table = { now, normalized, isSaved: saved.isSaved, onToggleSave: saved.toggle };
  return (
    <section id="recent-clears" className="homelogs" aria-label="Recent clears">
      <div className="homelogs__head">
        <h2 className="eyebrow">Recent clears</h2>
        <button
          type="button"
          className="homelogs__switch"
          role="switch"
          aria-checked={normalized}
          aria-label="Normalized percentile"
          onClick={() => setNormalized(!normalized)}
          title="Switch between bracketed and normalized percentiles (normalized is for party buffs; DPS only, supports keep their normal percentile)"
        >
          <span data-on={!normalized || undefined}>Bracketed</span>
          <span data-on={normalized || undefined}>Normalized</span>
        </button>
      </div>
      <div className="homelogs__body">
        {props.rosterNames.length > 0 && (
          <nav className="homelogs__chars" aria-label="Show one character's clears">
            {props.rosterNames.map((n) => {
              const count = findLogs(n).length;
              return (
                <button
                  key={n}
                  type="button"
                  className="homelogs__char"
                  aria-pressed={selected === n}
                  disabled={!!byName && count === 0}
                  title={byName && count === 0 ? "No public logs" : selected === n ? "Show all characters" : `Show ${n}'s last ${RECENT_LOGS} clears`}
                  onClick={() => setSelected((cur) => (cur === n ? null : n))}
                >
                  {n}
                </button>
              );
            })}
          </nav>
        )}
        <div className="homelogs__main">
          {!shown ? (
            <p className="muted small">Loading…</p>
          ) : shown.length > 0 ? (
            <LogTable logs={shown} {...table} />
          ) : props.error ? (
            <p className="muted small">
              {props.error}{" "}
              <button type="button" className="homelogs__retry" onClick={props.onRetry}>
                Retry
              </button>
            </p>
          ) : (
            <p className="muted small">No recent clears.</p>
          )}
        </div>
      </div>
      {saved.saved.length > 0 && (
        <>
          <h2 className="eyebrow homelogs__subhead">Saved logs</h2>
          <LogTable logs={saved.saved} scroll {...table} />
        </>
      )}
    </section>
  );
}

/** Uncleared raids across the roster, taken from the planner (its per-character "raids left"). */
const rosterRaidsLeft = (state: PlannerState) => state.characters.reduce((n, c) => n + raidsLeft(state, c).length, 0);

function RaidsLeft({ state, pending }: { state: PlannerState; pending?: boolean }) {
  const total = state.characters.reduce((n, c) => n + c.raids.filter((r) => raidById(r.raidId)).length, 0);
  if (total === 0) return null;
  const left = rosterRaidsLeft(state);
  return (
    <p className={`raidsleft${left === 0 && !pending ? " raidsleft--done" : ""}`}>
      Raids left this week: <span className={`raidsleft__num${pending ? " is-pending" : ""}`}>{left}</span>
    </p>
  );
}

/** A compact view of the planner roster: who's done, combat power and gold this week. */
function RosterSummary({ state, pending }: { state: PlannerState; pending?: boolean }) {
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
            <li key={c.id} className={done && !pending ? "is-done" : ""}>
              <a
                className="homeroster__name charname"
                href={characterPageUrl(regionOf(state, c), c.name)}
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
              <span className={`homeroster__raids small${pending ? " is-pending" : ""}`} title="Raids cleared this week">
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
  const [state, setState] = usePlanner(now);
  useRosterRefresh(state, setState);
  const recent = useRecentLogs(state, setState);
  const saved = useSavedLogs();
  const rosterNames = state.characters.map((c) => c.name);
  const showLogs = rosterNames.length > 0 || saved.saved.length > 0;
  // Keep the clear counts hidden until fresh logs are in and ticked, so they don't jump on refresh (at most 15s).
  const loadingLogs = recent.logs === null && rosterNames.some(Boolean);
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    if (!loadingLogs) return;
    const t = setTimeout(() => setWaitedOut(true), 15_000);
    return () => clearTimeout(t);
  }, [loadingLogs]);
  const countsPending = loadingLogs && !waitedOut;

  return (
    <section className="page page--home">
      <div className="home__hero">
        <div className="home__pills">
          <TodayEvents now={now} />
          <ServerStatus />
        </div>
        <header className="page__head page__head--center">
          <EventCountdown now={now} />
          <h1>Reset timers</h1>
          <p className="muted">NA &amp; EU servers · shown in your local time</p>
        </header>
        <div className="countdowns">
          <Countdown label="Daily reset" now={now} next={nextDailyReset(now, s)} />
          <Countdown label="Weekly reset" now={now} next={nextWeeklyReset(now, s)} />
        </div>
        <RosterSummary state={state} pending={countsPending} />
        <RaidsLeft state={state} pending={countsPending} />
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
      <RecentLogs logs={recent.logs} error={recent.error} onRetry={recent.retry} saved={saved} rosterNames={rosterNames} now={now} />
    </section>
  );
}
