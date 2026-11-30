import { PLANNER_RAIDS, raidById } from "../data/plannerRaids";

export type ResetKind = "weekly" | "daily";

/** A user-added activity. `gates` is optional: without it the activity is a single checkbox. */
export interface Activity {
  id: string;
  name: string;
  gates?: number;
  reset: ResetKind;
}

/** A raid on a character's list, at one difficulty (index into the raid's `modes`). */
export interface RaidSlot {
  raidId: string;
  mode: number;
}

export interface Character {
  id: string;
  name: string;
  /** Filled in when imported from a lostark.bible roster or typed in by hand. */
  className?: string;
  ilvl?: number;
  raids: RaidSlot[];
  extras: Activity[];
}

export interface PlannerState {
  version: 2;
  characters: Character[];
  /** `${characterId}:${itemId}` -> completed gate indexes (0-based). Item id is the raid id or activity id. */
  done: Record<string, number[]>;
  /** Start timestamps of the reset periods `done` belongs to. */
  periods: { daily: number; weekly: number };
  /** lostark.bible region of the roster, used to read clear logs. */
  region?: "NA" | "CE";
}

export const progressKey = (charId: string, itemId: string) => `${charId}:${itemId}`;
export const activityGates = (a: Activity) => a.gates ?? 1;

/** Highest difficulty of a raid the item level can enter, or -1. */
export function bestMode(raidId: string, ilvl: number): number {
  const raid = raidById(raidId);
  if (!raid) return -1;
  let best = -1;
  raid.modes.forEach((m, i) => {
    if (m.ilvl <= ilvl) best = i;
  });
  return best;
}

/** The three newest (non-Extreme) raids the item level can enter, at their highest difficulty, oldest first. */
export function pickRaids(ilvl: number | undefined): RaidSlot[] {
  if (!ilvl) return [];
  return PLANNER_RAIDS.filter((r) => !r.extreme && bestMode(r.id, ilvl) >= 0)
    .sort((a, b) => b.release - a.release)
    .slice(0, 3)
    .sort((a, b) => a.release - b.release)
    .map((r) => ({ raidId: r.id, mode: bestMode(r.id, ilvl) }));
}

export function newCharacter(id: string, name: string, info: { className?: string; ilvl?: number } = {}): Character {
  const ilvl = info.ilvl ? Math.floor(info.ilvl) : undefined;
  return { id, name: name.trim(), ...(info.className ? { className: info.className } : {}), ...(ilvl ? { ilvl } : {}), raids: pickRaids(ilvl), extras: [] };
}

export function defaultState(periods: PlannerState["periods"]): PlannerState {
  return { version: 2, characters: [], done: {}, periods };
}

function itemReset(char: Character | undefined, itemId: string): ResetKind | null {
  if (!char) return null;
  if (char.raids.some((r) => r.raidId === itemId)) return "weekly";
  return char.extras.find((a) => a.id === itemId)?.reset ?? null;
}

/** Clear progress for any reset type whose period has moved on, and drop progress for deleted items. */
export function rollover(state: PlannerState, periods: PlannerState["periods"]): PlannerState {
  const dailyChanged = state.periods.daily !== periods.daily;
  const weeklyChanged = state.periods.weekly !== periods.weekly;
  if (!dailyChanged && !weeklyChanged) return state;

  const chars = new Map(state.characters.map((c) => [c.id, c]));
  const done: PlannerState["done"] = {};
  for (const [key, gates] of Object.entries(state.done)) {
    const [charId, itemId] = key.split(":");
    const reset = itemReset(chars.get(charId), itemId);
    if (!reset) continue;
    if (reset === "daily" && dailyChanged) continue;
    if (reset === "weekly" && weeklyChanged) continue;
    done[key] = gates;
  }
  return { ...state, done, periods };
}

const dropDone = (done: PlannerState["done"], test: (charId: string, itemId: string) => boolean) =>
  Object.fromEntries(Object.entries(done).filter(([k]) => !test(...(k.split(":") as [string, string]))));

const mapChar = (state: PlannerState, charId: string, fn: (c: Character) => Character): PlannerState => ({
  ...state,
  characters: state.characters.map((c) => (c.id === charId ? fn(c) : c)),
});

export function toggleGate(state: PlannerState, charId: string, itemId: string, gate: number): PlannerState {
  const key = progressKey(charId, itemId);
  const cur = state.done[key] ?? [];
  const next = cur.includes(gate) ? cur.filter((g) => g !== gate) : [...cur, gate].sort((a, b) => a - b);
  return { ...state, done: { ...state.done, [key]: next } };
}

/** Mark every gate done, or clear them all if they already are. */
export function toggleAll(state: PlannerState, charId: string, itemId: string, gates: number): PlannerState {
  const key = progressKey(charId, itemId);
  const complete = (state.done[key]?.length ?? 0) >= gates;
  const next = complete ? [] : Array.from({ length: gates }, (_, i) => i);
  return { ...state, done: { ...state.done, [key]: next } };
}

/** Swap the raid at `index` for another raid/difficulty. Progress is kept only if the raid stays the same. */
export function setRaid(state: PlannerState, charId: string, index: number, slot: RaidSlot): PlannerState {
  const char = state.characters.find((c) => c.id === charId);
  const old = char?.raids[index];
  if (!char || !old || !raidById(slot.raidId)) return state;
  if (char.raids.some((r, i) => i !== index && r.raidId === slot.raidId)) return state;
  const next = mapChar(state, charId, (c) => ({ ...c, raids: c.raids.map((r, i) => (i === index ? slot : r)) }));
  return old.raidId === slot.raidId ? next : { ...next, done: dropDone(next.done, (cid, iid) => cid === charId && iid === old.raidId) };
}

export function addRaid(state: PlannerState, charId: string, slot: RaidSlot): PlannerState {
  const raid = raidById(slot.raidId);
  if (!raid) return state;
  return mapChar(state, charId, (c) => {
    if (c.raids.some((r) => r.raidId === slot.raidId)) return c;
    const raids = [...c.raids, slot].sort((a, b) => (raidById(a.raidId)?.release ?? 0) - (raidById(b.raidId)?.release ?? 0));
    return { ...c, raids };
  });
}

export function removeRaid(state: PlannerState, charId: string, raidId: string): PlannerState {
  const next = mapChar(state, charId, (c) => ({ ...c, raids: c.raids.filter((r) => r.raidId !== raidId) }));
  return { ...next, done: dropDone(next.done, (cid, iid) => cid === charId && iid === raidId) };
}

export function addActivity(state: PlannerState, charId: string, act: Omit<Activity, "id">, id: string): PlannerState {
  const gates = act.gates ? Math.min(6, Math.max(1, Math.round(act.gates))) : undefined;
  const clean: Activity = { id, name: act.name.trim(), reset: act.reset, ...(gates ? { gates } : {}) };
  return mapChar(state, charId, (c) => ({ ...c, extras: [...c.extras, clean] }));
}

export function removeActivity(state: PlannerState, charId: string, actId: string): PlannerState {
  const next = mapChar(state, charId, (c) => ({ ...c, extras: c.extras.filter((a) => a.id !== actId) }));
  return { ...next, done: dropDone(next.done, (cid, iid) => cid === charId && iid === actId) };
}

export function addCharacter(state: PlannerState, char: Character): PlannerState {
  return { ...state, characters: [...state.characters, char] };
}

/**
 * Add imported roster characters (with raids picked from their item level). Characters already in
 * the planner (same name, any case) only get their class and item level refreshed.
 */
export function importCharacters(
  state: PlannerState,
  incoming: { name: string; className: string; ilvl: number }[],
  makeId: () => string,
): PlannerState {
  let characters = [...state.characters];
  for (const m of incoming) {
    const i = characters.findIndex((c) => c.name.toLowerCase() === m.name.toLowerCase());
    if (i >= 0) characters[i] = { ...characters[i], ...(m.className ? { className: m.className } : {}), ilvl: Math.floor(m.ilvl) };
    else characters = [...characters, newCharacter(makeId(), m.name, m)];
  }
  return { ...state, characters };
}

/**
 * Mark gates cleared according to logs (`clears`: character id -> raid id -> gate indexes).
 * Only raids already on the character's list are touched, and nothing is ever unticked.
 * Returns the new state and how many gates were newly marked.
 */
export function applyClears(state: PlannerState, clears: Record<string, Record<string, number[]>>): { state: PlannerState; added: number } {
  let added = 0;
  const done = { ...state.done };
  for (const char of state.characters) {
    const byRaid = clears[char.id];
    if (!byRaid) continue;
    for (const slot of char.raids) {
      const raid = raidById(slot.raidId);
      const gates = byRaid[slot.raidId]?.filter((g) => raid && g >= 0 && g < raid.gates);
      if (!gates?.length) continue;
      const key = progressKey(char.id, slot.raidId);
      const cur = done[key] ?? [];
      const fresh = gates.filter((g) => !cur.includes(g));
      if (!fresh.length) continue;
      added += fresh.length;
      done[key] = [...cur, ...fresh].sort((a, b) => a - b);
    }
  }
  return added ? { state: { ...state, done }, added } : { state, added };
}

/** Raids on a character's list with gates still to clear this week. */
export function raidsLeft(state: PlannerState, char: Character): { raidId: string; name: string; mode: string; left: number[] }[] {
  const out: { raidId: string; name: string; mode: string; left: number[] }[] = [];
  for (const slot of char.raids) {
    const raid = raidById(slot.raidId);
    if (!raid) continue;
    const done = state.done[progressKey(char.id, slot.raidId)] ?? [];
    const left = Array.from({ length: raid.gates }, (_, i) => i).filter((g) => !done.includes(g));
    if (left.length) out.push({ raidId: raid.id, name: raid.name, mode: (raid.modes[slot.mode] ?? raid.modes[0]).label, left });
  }
  return out;
}

export function renameCharacter(state: PlannerState, id: string, name: string): PlannerState {
  return mapChar(state, id, (c) => ({ ...c, name: name.trim() }));
}

export function removeCharacter(state: PlannerState, id: string): PlannerState {
  return {
    ...state,
    characters: state.characters.filter((c) => c.id !== id),
    done: dropDone(state.done, (cid) => cid === id),
  };
}

interface PlannerV1 {
  version: 1;
  characters: { id: string; name: string; className?: string; ilvl?: number }[];
  activities: { id: string; name: string; gates: number; reset: ResetKind }[];
  done: Record<string, number[]>;
  periods: { daily: number; weekly: number };
}

/** v1 shared one activity list across characters. Known raids become raid slots, the rest custom activities. */
function migrateV1(v: PlannerV1): PlannerState {
  const characters = v.characters.map((c): Character => {
    const raids: RaidSlot[] = [];
    const extras: Activity[] = [];
    for (const a of v.activities) {
      const raid = raidById(a.id);
      if (raid) raids.push({ raidId: raid.id, mode: c.ilvl ? Math.max(0, bestMode(raid.id, c.ilvl)) : Math.min(1, raid.modes.length - 1) });
      else extras.push({ id: a.id, name: a.name, reset: a.reset, ...(a.gates > 1 ? { gates: a.gates } : {}) });
    }
    raids.sort((a, b) => (raidById(a.raidId)?.release ?? 0) - (raidById(b.raidId)?.release ?? 0));
    return { id: c.id, name: c.name, ...(c.className ? { className: c.className } : {}), ...(c.ilvl ? { ilvl: c.ilvl } : {}), raids, extras };
  });
  return { version: 2, characters, done: v.done ?? {}, periods: v.periods };
}

/** Validate data loaded from storage, upgrading older versions. Returns null when unusable. */
export function loadPlanner(v: unknown): PlannerState | null {
  const s = v as PlannerState | PlannerV1 | null;
  if (!s || typeof s !== "object" || !Array.isArray(s.characters) || typeof s.done !== "object") return null;
  if (typeof s.periods?.daily !== "number" || typeof s.periods?.weekly !== "number") return null;
  if (s.version === 1) return Array.isArray(s.activities) ? migrateV1(s) : null;
  if (s.version !== 2) return null;
  return s.characters.every((c) => Array.isArray(c.raids) && Array.isArray(c.extras)) ? s : null;
}
