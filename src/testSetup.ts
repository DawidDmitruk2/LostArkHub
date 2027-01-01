import { vi } from "vitest";

// The planner changes to Part 2 raids by date. Tests are written for Part 1 unless they set a later date themselves.
vi.setSystemTime(Date.UTC(2027, 0, 2));
