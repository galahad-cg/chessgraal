import { beforeEach, describe, expect, it } from "vitest";
import { BULK_CONFIRM_FROM, countPlies, estimateSeriesMs, livePerPly, pliesFromEnd, recordAnalysisSpeed, remainingSeriesMs, typicalGameMs } from "../lib/analysisSpeed";
import type { LibraryGame } from "../lib/library";
import { formatApproxGameDuration } from "../lib/numbers";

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

  it("prices a 40-move game at a measured depth only", () => {
    expect(typicalGameMs(17)).toBeNull();
    recordAnalysisSpeed(17, 4000, 40);
    expect(typicalGameMs(17)).toBeCloseTo(8000);
    expect(typicalGameMs(20)).toBeNull();
  });

  it("writes the time of one game in seconds, then in minutes", () => {
    expect([300, 6300, 33000, 59000, 80000, 120000, 320000].map((ms) => formatApproxGameDuration(ms, "fr"))).toEqual([
      "environ 1 s", "environ 6 s", "environ 35 s", "environ 1 min", "environ 1 min 20", "environ 2 min", "environ 5 min",
    ]);
  });

  it("asks for a confirmation from 50 games", () => {
    expect(BULK_CONFIRM_FROM).toBe(50);
  });
});

describe("time left in a series", () => {
  beforeEach(() => localStorage.clear());
  const two = [game("1. e4 e5 2. Nf3 Nc6"), game("1. d4 d5 2. c4 e6")];

  it("prices the unfinished part of the running game plus the games after it", () => {
    const fromEnd = pliesFromEnd(two);
    expect(fromEnd).toEqual([8, 4, 0]);
    expect(remainingSeriesMs(fromEnd, 0, 0, 15)).toBeNull();
    recordAnalysisSpeed(15, 4000, 40);
    expect(remainingSeriesMs(fromEnd, 0, 0, 15)).toBeCloseTo(800);
    expect(remainingSeriesMs(fromEnd, 0, 0.5, 15)).toBeCloseTo(600);
    expect(remainingSeriesMs(fromEnd, 1, 1, 15)).toBeCloseTo(0);
    expect(remainingSeriesMs(fromEnd, 2, 0, 15)).toBeNull();
  });
});

describe("live speed of the game in progress", () => {
  beforeEach(() => localStorage.clear());

  it("waits for enough progress, then prices the series without any stored measure", () => {
    expect(livePerPly(1000, 0.5, 40)).toBeNull();
    expect(livePerPly(3000, 0.02, 40)).toBeNull();
    expect(livePerPly(3000, 0.5, 5)).toBeNull();
    const perPly = livePerPly(3000, 0.5, 40);
    expect(perPly).toBeCloseTo(150);
    const fromEnd = pliesFromEnd([game("1. e4 e5 2. Nf3 Nc6"), game("1. d4 d5 2. c4 e6")]);
    expect(remainingSeriesMs(fromEnd, 0, 0.5, 15, null)).toBeNull();
    expect(remainingSeriesMs(fromEnd, 0, 0.5, 15, perPly)).toBeCloseTo((4 * 0.5 + 4) * 150, 0);
  });

  it("prefers the stored measure to the live one", () => {
    recordAnalysisSpeed(15, 4000, 40);
    const fromEnd = pliesFromEnd([game("1. e4 e5 2. Nf3 Nc6"), game("1. d4 d5 2. c4 e6")]);
    expect(remainingSeriesMs(fromEnd, 0, 0, 15, 9999)).toBeCloseTo(800);
  });
});
