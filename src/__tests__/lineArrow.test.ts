import { describe, expect, it } from "vitest";
import { nextLineArrow } from "../lib/lineArrow";

const pv = ["e4e5", "f6d5", "d2d4"];

describe("nextLineArrow", () => {
  it("shows the next move at every step, alternating sides", () => {
    expect([0, 1, 2].map((ply) => nextLineArrow(pv, ply, "w"))).toEqual([
      { uci: "e4e5", side: "w" },
      { uci: "f6d5", side: "b" },
      { uci: "d2d4", side: "w" },
    ]);
    expect(nextLineArrow(pv, 1, "b")).toEqual({ uci: "f6d5", side: "w" });
  });

  it("shows nothing at the end of the line or without a line", () => {
    expect(nextLineArrow(pv, 3, "w")).toBeNull();
    expect(nextLineArrow(undefined, 0, "w")).toBeNull();
  });
});
