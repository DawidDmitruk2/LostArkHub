/**
 * Remembers, across page loads, whether this browser has edits the account doesn't have yet (the tab was closed before
 * the save, or the save failed) and which saved version they were made on.
 */
import { load, save } from "./storage";

const KEY = "lah.sync";
interface SyncState {
  /** updatedAt of the account data this browser last loaded or saved. */
  base: string | null;
  dirty: boolean;
}
const read = () => load<SyncState>(KEY, { base: null, dirty: false });

export const markDirty = () => !read().dirty && save(KEY, { ...read(), dirty: true });
export const markSynced = (updatedAt: string | null, dirty = false) => save(KEY, { base: updatedAt, dirty });

/** Upload this browser's data instead of loading the account's: only when nothing else has saved since these edits began. */
export function hasUnsaved(accountUpdatedAt: string | null): boolean {
  const s = read();
  return s.dirty && s.base !== null && s.base === accountUpdatedAt;
}
