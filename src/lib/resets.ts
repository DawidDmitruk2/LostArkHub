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

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86_400);
  const h = Math.floor((total % 86_400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m ${pad(sec)}s` : `${pad(h)}h ${pad(m)}m ${pad(sec)}s`;
}
