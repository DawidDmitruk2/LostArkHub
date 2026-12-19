import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearDraft, draftsToOpen, loadDrafts, saveDraft } from "./noteDrafts";

const draft = { title: "T", body: "B", images: [], preview: true };

beforeEach(() => {
  const map = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) });
});

describe("TL;DR drafts", () => {
  it("keeps each note's draft until it is cleared", () => {
    saveDraft("a", draft);
    saveDraft("b", { ...draft, title: "Other" });
    clearDraft("a");
    expect(loadDrafts()).toEqual({ b: { ...draft, title: "Other" } });
  });

  it("reopens an unpublished note and an edited one", () => {
    expect(draftsToOpen({ fresh: draft, n2: draft }, ["n1", "n2"])).toEqual({ unpublished: "fresh", editing: "n2" });
    expect(draftsToOpen({}, ["n1"])).toEqual({});
  });
});
