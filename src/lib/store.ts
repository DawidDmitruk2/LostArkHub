import { useCallback, useSyncExternalStore } from "react";
import { load, save } from "./storage";

/**
 * Small app-wide store for user data that is saved locally and, when signed in,
 * synced to the account. Keys map 1:1 to localStorage keys.
 */
export const SYNC_KEYS = { planner: "lah.planner", builds: "lah.builds", groups: "lah.groups", notepad: "lah.notepad", friendNames: "lah.friendNames", savedLogs: "lah.savedLogs", transfer: "lah.transfer", rosterCard: "lah.rosterCard" } as const;
export type SyncKey = keyof typeof SYNC_KEYS;
export type UserData = Partial<Record<SyncKey, unknown>>;

type Listener = () => void;
type ChangeListener = (key: SyncKey, origin: "local" | "remote") => void;

const cache = new Map<SyncKey, unknown>();
const listeners = new Set<Listener>();
const changeListeners = new Set<ChangeListener>();

export function getValue(key: SyncKey): unknown {
  if (!cache.has(key)) cache.set(key, typeof window === "undefined" ? undefined : load<unknown>(SYNC_KEYS[key], undefined));
  return cache.get(key);
}

function write(key: SyncKey, value: unknown, origin: "local" | "remote") {
  if (Object.is(cache.get(key), value)) return;
  cache.set(key, value);
  save(SYNC_KEYS[key], value);
  listeners.forEach((l) => l());
  changeListeners.forEach((l) => l(key, origin));
}

export const setValue = (key: SyncKey, value: unknown) => write(key, value, "local");

/** Everything that would be uploaded to the account. */
export function snapshot(): UserData {
  const out: UserData = {};
  for (const k of Object.keys(SYNC_KEYS) as SyncKey[]) {
    const v = getValue(k);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** Replace local data with data from the account. */
export function applyRemote(data: UserData) {
  for (const k of Object.keys(SYNC_KEYS) as SyncKey[]) if (k in data) write(k, data[k], "remote");
}

export function onChange(fn: ChangeListener) {
  changeListeners.add(fn);
  return () => void changeListeners.delete(fn);
}

function subscribe(fn: Listener) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/**
 * useState-like hook backed by the store. `fallback` is used when nothing valid is stored;
 * `normalize` can fix up stored data (validation, reset rollover) on read.
 */
export function useStored<T>(key: SyncKey, fallback: () => T, normalize: (v: unknown) => T | null = (v) => (v as T) ?? null) {
  const raw = useSyncExternalStore(subscribe, () => getValue(key), () => undefined);
  let value = normalize(raw);
  if (value === null) value = fallback();

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = normalize(getValue(key)) ?? fallback();
      setValue(key, typeof next === "function" ? (next as (p: T) => T)(prev) : next);
    },
    // fallback/normalize are expected to be stable module-level functions or cheap closures
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set] as const;
}
