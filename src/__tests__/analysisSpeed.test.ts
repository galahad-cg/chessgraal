import { beforeEach, describe, expect, it } from "vitest";
import { BULK_CONFIRM_FROM, countPlies, estimateSeriesMs, recordAnalysisSpeed } from "../lib/analysisSpeed";
import type { LibraryGame } from "../lib/library";

const game = (pgn: string): LibraryGame => ({ id: "g", date: "", white: "A", black: "B", result: "*", pgn });

describe("analysis speed", () => {
  beforeEach(() => localStorage.clear());

  it("counts half-moves, ignoring headers, comments, variations and the result", () => {
    expect(countPlies('[Event "x"]\n\n1. e4 e5 2. Nf3 {a comment} (2. f4 exf4) Nc6 1-0')).toBe(4);
    expect(countPlies("1. e4 1... e5 2. Nf3 *")).toBe(3);
  });

  it("gives no estimate until a game was measured at that depth", () => {
    expect(estimateSeriesMs([game("1. e4 e5")], 15)).toBeNull();
    recordAnalysisSpeed(15, 4000, 40);
    expect(estimateSeriesMs([game("1. e4 e5 2. Nf3 Nc6")], 15)).toBeCloseTo(400);
    expect(estimateSeriesMs([game("1. e4 e5")], 20)).toBeNull();
  });

  it("ignores a measure too short to mean anything and keeps a running average", () => {
    recordAnalysisSpeed(15, 100, 4);
    expect(estimateSeriesMs([game("1. e4 e5")], 15)).toBeNull();
    recordAnalysisSpeed(15, 4000, 40);
    recordAnalysisSpeed(15, 8000, 40);
    expect(estimateSeriesMs([game("1. e4")], 15)).toBeCloseTo(130);
  });

  it("asks for a confirmation from 50 games", () => {
    expect(BULK_CONFIRM_FROM).toBe(50);
  });
});
