import { describe, expect, it } from "vitest";
import { scatter, wasMissed } from "../lib/missedExercises";

describe("wasMissed", () => {
  it("counts a failure, a solution shown and two hints, not a single hint", () => {
    expect(wasMissed({ lastOk: false, lastHints: 0 })).toBe(true);
    expect(wasMissed({ lastOk: true, lastHints: 3 })).toBe(true);
    expect(wasMissed({ lastOk: true, lastHints: 2 })).toBe(false);
    expect(wasMissed(undefined)).toBe(false);
  });
});

describe("scatter", () => {
  it("keeps the order of the others and the first places, up to the very end", () => {
    expect(scatter(["x"], ["a", "b", "c"], () => 0)).toEqual(["a", "x", "b", "c"]);
    expect(scatter(["x"], ["a", "b", "c"], () => 0.99)).toEqual(["a", "b", "c", "x"]);
    expect(scatter(["x", "y"], ["a", "b"], () => 0, 2)).toEqual(["a", "b", "y", "x"]);
  });
  it("still gives a session when everything was missed", () => {
    expect(scatter(["x", "y"], [], () => 0)).toHaveLength(2);
  });
});
