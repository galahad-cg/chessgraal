import { describe, expect, it } from "vitest";
import { drawnLineSides } from "./drawnLine";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("drawnLineSides", () => {
  it("gives each move of a line to its side", () => {
    expect(drawnLineSides(START, ["e2e4", "e7e5", "g1f3"])).toEqual(["w", "b", "w"]);
  });

  it("starts with the side to move, castling and promotion included", () => {
    expect(drawnLineSides("4k2r/P7/8/8/8/8/8/4K3 b k - 0 1", ["e8g8", "a7a8"])).toEqual(["b", "w"]);
  });

  it("sees no line in one arrow, in several ideas of one side, or in moves of the side not to move", () => {
    expect(drawnLineSides(START, ["e2e4"])).toEqual([]);
    expect(drawnLineSides(START, ["e2e4", "d2d4"])).toEqual([]);
    expect(drawnLineSides(START, ["e7e5", "e2e4"])).toEqual([]);
  });

  it("stops at the first arrow that cannot be played", () => {
    expect(drawnLineSides(START, ["e2e4", "e7e5", "a1a8", "g1f3"])).toEqual(["w", "b"]);
  });

  it("does not fail on a position without kings", () => {
    expect(drawnLineSides("8/8/8/8/8/8/8/8 w - - 0 1", ["e2e4", "e7e5"])).toEqual([]);
  });
});
