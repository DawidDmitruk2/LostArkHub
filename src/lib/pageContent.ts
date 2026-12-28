import { useEffect, useState } from "react";
import { api, useAuth } from "./auth";

interface PageResponse<T> {
  content: T | null;
  updatedAt: string | null;
  canEdit: boolean;
}

/** What was already fetched during this visit, so coming back to a page shows it at once. */
const fetched = new Map<string, unknown>();

/**
 * Content the site owner can edit in place, stored at /api/pages?page=…; `defaults` shows until they first save.
 * Pass no page to always use the defaults, read-only.
 */
export function usePageContent<T>(page: "builds" | "codex" | null, defaults: T) {
  const { status } = useAuth();
  const [content, setContent] = useState<T>(() => (page && (fetched.get(page) as T | undefined)) || defaults);
  const [loaded, setLoaded] = useState(!page || typeof window === "undefined" || fetched.has(page));
  const [canEdit, setCanEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load straight away; again when sign-in settles, so the owner gets the edit controls.
  useEffect(() => {
    if (!page) return;
    api<PageResponse<T>>(`/api/pages?page=${page}`)
      .then((d) => {
        const next = d.content ?? defaults;
        fetched.set(page, next);
        setContent(next);
        setCanEdit(d.canEdit);
      })
      .catch(() => undefined) // Keep the built-in content if the API isn't reachable.
      .finally(() => setLoaded(true));
  }, [status, page, defaults]);

  // Never stay on "Loading…" if the request hangs.
  useEffect(() => {
    const t = setTimeout(() => setLoaded(true), 8000);
    return () => clearTimeout(t);
  }, []);

  /** Saves for everyone; resolves to whether it worked. On failure the page keeps what it had. */
  const save = async (next: T): Promise<boolean> => {
    if (!page) return false;
    setSaving(true);
    try {
      const d = await api<PageResponse<T>>(`/api/pages?page=${page}`, { method: "PUT", body: JSON.stringify({ content: next }) });
      const saved = d.content ?? next;
      fetched.set(page, saved);
      setContent(saved);
      setError(null);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save");
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { content, loaded, canEdit, saving, error, save, clearError: () => setError(null) };
}

/** Swaps an entry with the nearest one before (-1) or after (1) it that `same` accepts; null if there is none. */
export function moved<T>(list: T[], i: number, dir: -1 | 1, same: (x: T) => boolean = () => true): T[] | null {
  let j = i + dir;
  while (j >= 0 && j < list.length && !same(list[j])) j += dir;
  if (j < 0 || j >= list.length) return null;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
