import { describe, expect, it } from "vitest";
import { drawnSides } from "./drawnLine";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("drawnSides", () => {
  it("gives each move of a line to its side", () => {
    expect(drawnSides(START, ["e2e4", "e7e5", "g1f3"])).toEqual({ sides: ["w", "b", "w"], played: 3 });
  });

  it("starts with the side to move, castling and promotion included", () => {
    expect(drawnSides("4k2r/P7/8/8/8/8/8/4K3 b k - 0 1", ["e8g8", "a7a8"])).toEqual({ sides: ["b", "w"], played: 2 });
  });

  it("gives a single arrow the side of its piece, even when it is not its turn", () => {
    expect(drawnSides(START, ["e2e4"])).toEqual({ sides: ["w"], played: 1 });
    expect(drawnSides(START, ["e7e5"])).toEqual({ sides: ["b"], played: 0 });
    expect(drawnSides(START, ["e7e5", "e2e4"])).toEqual({ sides: ["b", "w"], played: 0 });
  });

  it("never changes the side of an arrow with what is drawn next, nor with where it ends", () => {
    const line = ["e2e4", "d7d5", "e4d5", "d8d5", "b1c3"];
    const { sides } = drawnSides(START, line);
    line.forEach((uci, index) => {
      expect(drawnSides(START, line.slice(0, index + 1)).sides).toEqual(sides.slice(0, index + 1));
      expect(drawnSides(START, [...line.slice(0, index), `${uci.slice(0, 2)}h5`]).sides[index]).toBe(sides[index]);
    });
  });

  it("follows a piece from an arrow to the next, line or not", () => {
    expect(drawnSides(START, ["g8f6", "f6e4", "e4c3"]).sides).toEqual(["b", "b", "b"]);
  });

  it("stops the line at the first arrow that cannot be played", () => {
    expect(drawnSides(START, ["e2e4", "e7e5", "a1a8", "g1f3"])).toEqual({ sides: ["w", "b", "w", "w"], played: 2 });
  });

  it("does not fail on a position without kings, nor on an unreadable one", () => {
    expect(drawnSides("8/8/8/8/8/8/8/8 w - - 0 1", ["e2e4"])).toEqual({ sides: [null], played: 0 });
    expect(drawnSides("8/8/8/4p3/8/8/8/8 w - - 0 1", ["e5e4"]).sides).toEqual(["b"]);
    expect(drawnSides("", ["e2e4"])).toEqual({ sides: [null], played: 0 });
  });
});
