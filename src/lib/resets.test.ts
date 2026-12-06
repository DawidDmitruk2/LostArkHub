import { describe, expect, it } from "vitest";
import {
  formatDuration,
  lastDailyReset,
  lastWeeklyReset,
  nextDailyReset,
  nextWeeklyReset,
  progress,
  DAY,
  todaysEvents,
  nextSpawn,
} from "./resets";

const S = { hourUtc: 10, weeklyDay: 3 }; // Wednesday 10:00 UTC
const utc = (iso: string) => new Date(iso);

describe("daily reset", () => {
  it("is later the same day before reset hour", () => {
    expect(nextDailyReset(utc("2026-11-30T09:59:59Z"), S).toISOString()).toBe("2026-11-30T10:00:00.000Z");
  });
  it("rolls to tomorrow at and after reset hour", () => {
    expect(nextDailyReset(utc("2026-11-30T10:00:00Z"), S).toISOString()).toBe("2026-12-01T10:00:00.000Z");
    expect(nextDailyReset(utc("2026-11-30T23:00:00Z"), S).toISOString()).toBe("2026-12-01T10:00:00.000Z");
  });
  it("last reset is yesterday before reset hour", () => {
    expect(lastDailyReset(utc("2026-12-01T03:00:00Z"), S).toISOString()).toBe("2026-11-30T10:00:00.000Z");
  });
  it("crosses month and year boundaries", () => {
    expect(nextDailyReset(utc("2026-12-31T12:00:00Z"), S).toISOString()).toBe("2027-01-01T10:00:00.000Z");
  });
});

describe("weekly reset", () => {
  it("Monday points to Wednesday of the same week", () => {
    // 2026-11-30 is a Monday
    expect(nextWeeklyReset(utc("2026-11-30T12:00:00Z"), S).toISOString()).toBe("2026-12-02T10:00:00.000Z");
  });
  it("Wednesday before reset hour is still the same day", () => {
    expect(nextWeeklyReset(utc("2026-12-02T09:30:00Z"), S).toISOString()).toBe("2026-12-02T10:00:00.000Z");
    expect(lastWeeklyReset(utc("2026-12-02T09:30:00Z"), S).toISOString()).toBe("2026-11-25T10:00:00.000Z");
  });
  it("Wednesday at reset hour rolls a full week", () => {
    expect(nextWeeklyReset(utc("2026-12-02T10:00:00Z"), S).toISOString()).toBe("2026-12-09T10:00:00.000Z");
  });
  it("Thursday goes to next Wednesday", () => {
    expect(nextWeeklyReset(utc("2026-12-03T00:00:00Z"), S).toISOString()).toBe("2026-12-09T10:00:00.000Z");
  });
});

describe("helpers", () => {
  it("formats durations", () => {
    expect(formatDuration(0)).toBe("00h 00m 00s");
    expect(formatDuration(3_661_000)).toBe("01h 01m 01s");
    expect(formatDuration(2 * DAY + 5_000)).toBe("2d 00h 00m 05s");
    expect(formatDuration(-10)).toBe("00h 00m 00s");
  });
  it("clamps progress", () => {
    const last = utc("2026-11-30T10:00:00Z");
    expect(progress(utc("2026-11-30T22:00:00Z"), last, DAY)).toBeCloseTo(0.5);
    expect(progress(utc("2026-11-29T22:00:00Z"), last, DAY)).toBe(0);
  });
});

describe("todaysEvents", () => {
  it("follows the game day, not the calendar day", () => {
    // Sunday 09:59 UTC is still Saturday's game day.
    expect(todaysEvents(utc("2026-12-06T09:59:00Z"), S)).toEqual(["Chaos Gate"]);
    expect(todaysEvents(utc("2026-12-06T10:00:00Z"), S)).toEqual(["Chaos Gate", "Field Boss"]);
  });
  it("has field boss on Tuesday and nothing on Wednesday", () => {
    expect(todaysEvents(utc("2026-12-08T12:00:00Z"), S)).toEqual(["Field Boss"]);
    expect(todaysEvents(utc("2026-12-09T12:00:00Z"), S)).toEqual([]);
  });
});

describe("nextSpawn", () => {
  it("is the next full hour on an event day", () => {
    expect(nextSpawn(utc("2026-12-06T12:34:00Z"), "Field Boss", S).toISOString()).toBe("2026-12-06T13:00:00.000Z");
    expect(nextSpawn(utc("2026-12-06T13:00:00Z"), "Field Boss", S).toISOString()).toBe("2026-12-06T14:00:00.000Z");
  });
  it("skips to the first hour of the next event day", () => {
    // Sunday's game day ends at Monday 10:00 UTC; Monday has no Field Boss, Tuesday does.
    expect(nextSpawn(utc("2026-12-07T09:30:00Z"), "Field Boss", S).toISOString()).toBe("2026-12-08T10:00:00.000Z");
    // Wednesday has nothing; the next Chaos Gate is Thursday's first hour.
    expect(nextSpawn(utc("2026-12-09T15:10:00Z"), "Chaos Gate", S).toISOString()).toBe("2026-12-10T10:00:00.000Z");
  });
});
