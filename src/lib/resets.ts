export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const WEEK = 7 * DAY;

export interface ResetSchedule {
  /** Hour of day (UTC) when the reset happens. */
  hourUtc: number;
  /** Day of week (UTC) for the weekly reset, 0 = Sunday ... 6 = Saturday. */
  weeklyDay: number;
}

/** Most recent daily reset at or before `now`. */
export function lastDailyReset(now: Date, s: ResetSchedule): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), s.hourUtc));
  if (d.getTime() > now.getTime()) d.setTime(d.getTime() - DAY);
  return d;
}

/** Next daily reset strictly after `now`. */
export function nextDailyReset(now: Date, s: ResetSchedule): Date {
  return new Date(lastDailyReset(now, s).getTime() + DAY);
}

/** Most recent weekly reset at or before `now`. */
export function lastWeeklyReset(now: Date, s: ResetSchedule): Date {
  const daily = lastDailyReset(now, s);
  const daysBack = (daily.getUTCDay() - s.weeklyDay + 7) % 7;
  return new Date(daily.getTime() - daysBack * DAY);
}

/** Next weekly reset strictly after `now`. */
export function nextWeeklyReset(now: Date, s: ResetSchedule): Date {
  return new Date(lastWeeklyReset(now, s).getTime() + WEEK);
}

/** Fraction (0..1) of the current period that has elapsed. */
export function progress(now: Date, last: Date, periodMs: number): number {
  return Math.min(1, Math.max(0, (now.getTime() - last.getTime()) / periodMs));
}

export function splitDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

export function formatDuration(ms: number): string {
  const { days: d, hours: h, minutes: m, seconds: sec } = splitDuration(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m ${pad(sec)}s` : `${pad(h)}h ${pad(m)}m ${pad(sec)}s`;
}

export type WorldEvent = "Chaos Gate" | "Field Boss";
export const WORLD_EVENTS: WorldEvent[] = ["Chaos Gate", "Field Boss"];

/** Game days (by UTC weekday of the daily reset) each event runs on: Mon, Thu, Sat, Sun / Tue, Fri, Sun. */
const EVENT_DAYS: Record<WorldEvent, number[]> = { "Chaos Gate": [1, 4, 6, 0], "Field Boss": [2, 5, 0] };

const eventsOnGameDay = (at: Date, s: ResetSchedule) => {
  const day = lastDailyReset(at, s).getUTCDay();
  return WORLD_EVENTS.filter((e) => EVENT_DAYS[e].includes(day));
};

/** What spawns hourly on the current game day; the game day starts at the daily reset, not midnight. */
export function todaysEvents(now: Date, s: ResetSchedule): WorldEvent[] {
  return eventsOnGameDay(now, s);
}

/** Next spawn of `event` strictly after `now`: events spawn on the hour, every hour of their game days. */
export function nextSpawn(now: Date, event: WorldEvent, s: ResetSchedule): Date {
  let t = Math.floor(now.getTime() / HOUR) * HOUR + HOUR;
  for (let i = 0; i <= 8 * 24; i++, t += HOUR) {
    if (eventsOnGameDay(new Date(t), s).includes(event)) return new Date(t);
  }
  throw new Error(`no spawn day for ${event}`);
}
