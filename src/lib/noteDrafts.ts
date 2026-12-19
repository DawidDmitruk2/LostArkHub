import { load, save } from "./storage";

/** Unpublished TL;DR text by note id, kept on this device until the note is published or the draft is discarded. */
export interface NoteDraft {
  title: string;
  body: string;
  images: { id: string }[];
  /** Was the preview open? */
  preview: boolean;
}

const KEY = "lah.tldrDrafts";

export const loadDrafts = () => load<Record<string, NoteDraft>>(KEY, {});

export function saveDraft(id: string, draft: NoteDraft): void {
  save(KEY, { ...loadDrafts(), [id]: draft });
}

export function clearDraft(id: string): void {
  const { [id]: gone, ...rest } = loadDrafts();
  if (gone) save(KEY, rest);
}

/** Which drafts to reopen: one of a note that isn't published yet, and one of a published note. */
export function draftsToOpen(drafts: Record<string, NoteDraft>, noteIds: string[]): { unpublished?: string; editing?: string } {
  const ids = Object.keys(drafts);
  return { unpublished: ids.find((id) => !noteIds.includes(id)), editing: noteIds.find((id) => ids.includes(id)) };
}
