import type { ResetSchedule } from "../lib/resets";

/**
 * Lost Ark global servers (NA East, NA West, EU Central) share the same reset:
 * daily at 10:00 UTC, weekly on Wednesday at 10:00 UTC.
 */
export const RESET_SCHEDULE: ResetSchedule = { hourUtc: 10, weeklyDay: 3 };

export interface Task {
  id: string;
  label: string;
  note?: string;
}

export const DAILY_TASKS: Task[] = [
  { id: "chaos", label: "Chaos Dungeon", note: "Uses rest bonus if skipped" },
  { id: "guardian", label: "Guardian Raid", note: "Uses rest bonus if skipped" },
  { id: "una-daily", label: "Una's Daily Tasks" },
  { id: "guild-donate", label: "Guild donation & research support" },
  { id: "rapport", label: "Rapport songs & emotes" },
  { id: "event", label: "Chaos Gate / Field Boss", note: "Check in-game schedule" },
];

export const WEEKLY_TASKS: Task[] = [
  { id: "raids", label: "Gold-earning raid clears", note: "Up to 3 per character" },
  { id: "una-weekly", label: "Una's Weekly Tasks" },
  { id: "guild-weekly", label: "Guild weekly tasks" },
  { id: "shops", label: "Weekly shop refresh (Pirate, Guild, Cube)" },
  { id: "paradise", label: "Weekly content limits & tickets" },
];
