export type ResetKind = "weekly" | "daily";

export interface Activity {
  id: string;
  name: string;
  gates: number;
  reset: ResetKind;
}

export interface Character {
  id: string;
  name: string;
  /** Filled in when imported from a lostark.bible roster. */
  className?: string;
  ilvl?: number;
}

export interface PlannerState {
  version: 1;
  characters: Character[];
  activeId: string;
  activities: Activity[];
  /** `${characterId}:${activityId}` -> completed gate indexes (0-based). */
  done: Record<string, number[]>;
  /** Start timestamps of the reset periods `done` belongs to. */
  periods: { daily: number; weekly: number };
}

export const DEFAULT_ACTIVITIES: Activity[] = [
  { id: "cathedral", name: "Horizon Cathedral", gates: 2, reset: "weekly" },
  { id: "serca", name: "Serca", gates: 2, reset: "weekly" },
  { id: "belgardin", name: "Belgardin", gates: 2, reset: "weekly" },
];

export const progressKey = (charId: string, actId: string) => `${charId}:${actId}`;

export function defaultState(periods: PlannerState["periods"]): PlannerState {
  return {
    version: 1,
    characters: [{ id: "main", name: "Main" }],
    activeId: "main",
    activities: DEFAULT_ACTIVITIES.map((a) => ({ ...a })),
    done: {},
    periods,
  };
}

/** Clear progress for any reset type whose period has moved on, and drop progress for deleted items. */
export function rollover(state: PlannerState, periods: PlannerState["periods"]): PlannerState {
  const dailyChanged = state.periods.daily !== periods.daily;
  const weeklyChanged = state.periods.weekly !== periods.weekly;
  const acts = new Map(state.activities.map((a) => [a.id, a]));
  const chars = new Set(state.characters.map((c) => c.id));
  if (!dailyChanged && !weeklyChanged) return state;

  const done: PlannerState["done"] = {};
  for (const [key, gates] of Object.entries(state.done)) {
    const [charId, actId] = key.split(":");
    const act = acts.get(actId);
    if (!act || !chars.has(charId)) continue;
    if (act.reset === "daily" && dailyChanged) continue;
    if (act.reset === "weekly" && weeklyChanged) continue;
    done[key] = gates;
  }
  return { ...state, done, periods };
}

export function toggleGate(state: PlannerState, charId: string, actId: string, gate: number): PlannerState {
  const key = progressKey(charId, actId);
  const cur = state.done[key] ?? [];
  const next = cur.includes(gate) ? cur.filter((g) => g !== gate) : [...cur, gate].sort((a, b) => a - b);
  return { ...state, done: { ...state.done, [key]: next } };
}

/** Mark every gate done, or clear them all if they already are. */
export function toggleAll(state: PlannerState, charId: string, act: Activity): PlannerState {
  const key = progressKey(charId, act.id);
  const complete = (state.done[key]?.length ?? 0) >= act.gates;
  const next = complete ? [] : Array.from({ length: act.gates }, (_, i) => i);
  return { ...state, done: { ...state.done, [key]: next } };
}

export function addActivity(state: PlannerState, act: Omit<Activity, "id">, id: string): PlannerState {
  const gates = Math.min(6, Math.max(1, Math.round(act.gates)));
  return { ...state, activities: [...state.activities, { ...act, gates, name: act.name.trim(), id }] };
}

export function removeActivity(state: PlannerState, actId: string): PlannerState {
  const done = Object.fromEntries(Object.entries(state.done).filter(([k]) => k.split(":")[1] !== actId));
  return { ...state, activities: state.activities.filter((a) => a.id !== actId), done };
}

export function addCharacter(state: PlannerState, name: string, id: string): PlannerState {
  return { ...state, characters: [...state.characters, { id, name: name.trim() }], activeId: id };
}

/**
 * Add imported roster characters. Characters already in the planner (same name, any case) get their
 * class and item level refreshed instead of being duplicated. An untouched default "Main" is replaced.
 */
export function importCharacters(
  state: PlannerState,
  incoming: { name: string; className: string; ilvl: number }[],
  makeId: () => string,
): PlannerState {
  if (incoming.length === 0) return state;
  const untouchedDefault =
    state.characters.length === 1 &&
    state.characters[0].id === "main" &&
    state.characters[0].name === "Main" &&
    !Object.keys(state.done).some((k) => k.startsWith("main:"));
  let characters = untouchedDefault ? [] : [...state.characters];
  for (const m of incoming) {
    const i = characters.findIndex((c) => c.name.toLowerCase() === m.name.toLowerCase());
    const info = { className: m.className, ilvl: Math.floor(m.ilvl) };
    if (i >= 0) characters[i] = { ...characters[i], ...info };
    else characters = [...characters, { id: makeId(), name: m.name, ...info }];
  }
  const activeId = characters.some((c) => c.id === state.activeId) ? state.activeId : characters[0].id;
  return { ...state, characters, activeId };
}

export function renameCharacter(state: PlannerState, id: string, name: string): PlannerState {
  return { ...state, characters: state.characters.map((c) => (c.id === id ? { ...c, name: name.trim() } : c)) };
}

export function removeCharacter(state: PlannerState, id: string): PlannerState {
  if (state.characters.length <= 1) return state;
  const characters = state.characters.filter((c) => c.id !== id);
  const done = Object.fromEntries(Object.entries(state.done).filter(([k]) => k.split(":")[0] !== id));
  const activeId = state.activeId === id ? characters[0].id : state.activeId;
  return { ...state, characters, done, activeId };
}

export function clearCharacter(state: PlannerState, charId: string): PlannerState {
  const done = Object.fromEntries(Object.entries(state.done).filter(([k]) => k.split(":")[0] !== charId));
  return { ...state, done };
}

/** Basic shape check for data loaded from storage. */
export function isPlannerState(v: unknown): v is PlannerState {
  const s = v as PlannerState;
  return (
    !!s &&
    s.version === 1 &&
    Array.isArray(s.characters) &&
    s.characters.length > 0 &&
    Array.isArray(s.activities) &&
    typeof s.done === "object" &&
    typeof s.periods?.daily === "number" &&
    typeof s.periods?.weekly === "number"
  );
}
