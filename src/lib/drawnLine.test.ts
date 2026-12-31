import { describe, expect, it } from "vitest";
import { playableArrows } from "./drawnLine";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("playableArrows", () => {
  it("counts the moves of a line", () => {
    expect(playableArrows(START, ["e2e4", "e7e5", "g1f3"])).toBe(3);
  });

  it("plays castling and promotion", () => {
    expect(playableArrows("4k2r/P7/8/8/8/8/8/4K3 b k - 0 1", ["e8g8", "a7a8"])).toBe(2);
  });

  it("sees no line in several ideas of one side, or in moves of the side not to move", () => {
    expect(playableArrows(START, ["e2e4", "d2d4", "g1f3"])).toBe(1);
    expect(playableArrows(START, ["e7e5", "e2e4"])).toBe(0);
  });

  it("stops at the first arrow that cannot be played", () => {
    expect(playableArrows(START, ["e2e4", "e7e5", "a1a8", "g1f3"])).toBe(2);
  });

  it("does not fail on a position without kings, nor on an unreadable one", () => {
    expect(playableArrows("8/8/8/8/8/8/8/8 w - - 0 1", ["e2e4"])).toBe(0);
    expect(playableArrows("", ["e2e4"])).toBe(0);
  });
});
