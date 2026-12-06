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

/** Game days (by UTC weekday of the daily reset) with Chaos Gates / Field Bosses: Mon, Thu, Sat, Sun / Tue, Fri, Sun. */
const CHAOS_GATE_DAYS = [1, 4, 6, 0];
const FIELD_BOSS_DAYS = [2, 5, 0];

/** What spawns hourly on the current game day; the game day starts at the daily reset, not midnight. */
export function todaysEvents(now: Date, s: ResetSchedule): string[] {
  const day = lastDailyReset(now, s).getUTCDay();
  return [CHAOS_GATE_DAYS.includes(day) && "Chaos Gate", FIELD_BOSS_DAYS.includes(day) && "Field Boss"].filter((e): e is string => !!e);
}
