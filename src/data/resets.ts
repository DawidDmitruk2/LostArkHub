import type { ResetSchedule } from "../lib/resets";

/**
 * Lost Ark global servers (NA East, NA West, EU Central) share the same reset:
 * daily at 10:00 UTC, weekly on Wednesday at 10:00 UTC.
 */
export const RESET_SCHEDULE: ResetSchedule = { hourUtc: 10, weeklyDay: 3 };
