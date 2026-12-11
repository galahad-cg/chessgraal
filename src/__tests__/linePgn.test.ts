import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { linePgn } from "../lib/linePgn";

function fensOf(sans: string[], start?: string) {
  const chess = new Chess(start);
  const fens = [chess.fen()];
  for (const san of sans) { chess.move(san); fens.push(chess.fen()); }
  return fens;
}

describe("PGN d'une ligne d'exploration", () => {
  it("rejoue les coups qui relient les positions", () => {
    expect(linePgn(fensOf(["e4", "e5", "Nf3"]))).toMatch(/1\. e4 e5 2\. Nf3 \*$/);
  });
  it("une ligne partie d'une autre position porte son FEN", () => {
    const start = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const pgn = linePgn(fensOf(["e4", "Kd7"], start));
    expect(pgn).toContain(`[FEN "${start}"]`);
    expect(pgn).toMatch(/1\. e4 Kd7 \*$/);
  });
  it("un saut impossible coupe la ligne", () => {
    const fens = [...fensOf(["e4"]), "4k3/8/8/8/8/8/8/4K3 w - - 0 1"];
    expect(linePgn(fens)).toMatch(/1\. e4 \*$/);
  });
  it("sans position, rien", () => {
    expect(linePgn([])).toBe("");
  });
});
