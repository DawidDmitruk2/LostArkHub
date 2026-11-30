import { describe, expect, it } from "vitest";
import { applyRemote, getValue, onChange, setValue, snapshot } from "./store";

describe("store", () => {
  it("tracks values, snapshots them and tags change origins", () => {
    const seen: string[] = [];
    const off = onChange((k, o) => seen.push(`${k}:${o}`));

    setValue("builds", [{ id: "1" }]);
    applyRemote({ planner: { version: 1 }, builds: [] });
    setValue("builds", getValue("builds")); // same value: no event
    off();
    setValue("planner", null);

    expect(seen).toEqual(["builds:local", "planner:remote", "builds:remote"]);
    expect(snapshot()).toEqual({ planner: null, builds: [] });
  });
});
