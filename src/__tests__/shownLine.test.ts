import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { followLine } from "../lib/shownLine";

const line = (...sans: string[]) => {
  const chess = new Chess();
  return [chess.fen(), ...sans.map((san) => { chess.move(san); return chess.fen(); })];
};

describe("followLine", () => {
  const fens = line("e4", "e5", "Nf3");

  it("extends the line by one legal move", () => {
    expect(followLine(fens.slice(0, 3), fens[3])).toEqual(fens);
  });

  it("cuts the line when stepping back, then branches from there", () => {
    expect(followLine(fens, fens[1])).toEqual(fens.slice(0, 2));
    const other = line("e4", "c5");
    expect(followLine(fens, other[2])).toEqual(other);
  });

  it("gives up on a position that the line cannot reach", () => {
    expect(followLine(fens, line("d4", "d5", "c4")[3])).toBeNull();
  });
});
