import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasUnsaved, markDirty, markSynced } from "./syncState";

beforeEach(() => {
  const m = new Map<string, string>();
  const localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  vi.stubGlobal("localStorage", localStorage);
  vi.stubGlobal("window", { localStorage });
});

describe("unsaved edits", () => {
  it("are uploaded on the next visit when the account hasn't changed since", () => {
    markSynced("v1");
    expect(hasUnsaved("v1")).toBe(false);
    markDirty();
    expect(hasUnsaved("v1")).toBe(true);
    markSynced("v2");
    expect(hasUnsaved("v2")).toBe(false);
  });

  it("never replace a newer save from another device, or another account's data", () => {
    markSynced("v1");
    markDirty();
    expect(hasUnsaved("v2")).toBe(false);
  });

  it("don't count before this browser has synced once", () => {
    markDirty();
    expect(hasUnsaved("v1")).toBe(false);
    expect(hasUnsaved(null)).toBe(false);
  });

  it("stay marked when more edits came in during the save", () => {
    markSynced("v1");
    markDirty();
    markSynced("v2", true);
    expect(hasUnsaved("v2")).toBe(true);
  });
});
