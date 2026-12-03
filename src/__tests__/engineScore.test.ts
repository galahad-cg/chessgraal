import { describe, expect, it } from "vitest";
import { afterFirstMove, asLineFromBefore, mateLengthAfterMove, mateToComparableScore } from "../lib/engineScore";

describe("engineScore", () => {
  it("ordonne les mats : mat rapide > mat lent > centipions > mat subi lent > mat subi rapide > maté", () => {
    const scores = [1, 3, null, -3, -1, 0].map((mate) => (mate === null ? 800 : mateToComparableScore(mate)));
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it("compte le coup joué dans la distance du mat", () => {
    // After Qh7#, the opponent is mated (mate 0): mate in 1 for the one who played.
    expect(asLineFromBefore({ scoreCp: -100000, mate: 0 })).toEqual({ scoreCp: mateToComparableScore(1), mate: 1 });
    // The opponent is mated in 1 after the move: mate in 2 from the previous position (like the MultiPV line).
    expect(asLineFromBefore({ scoreCp: mateToComparableScore(-1), mate: -1 })).toEqual({ scoreCp: mateToComparableScore(2), mate: 2 });
    // The opponent mates in 2 after the move: mate suffered in 2.
    expect(asLineFromBefore({ scoreCp: mateToComparableScore(2), mate: 2 })).toEqual({ scoreCp: mateToComparableScore(-2), mate: -2 });
    expect(asLineFromBefore({ scoreCp: 35, mate: null })).toEqual({ scoreCp: -35, mate: null });
  });

  it("afterFirstMove est l'inverse de asLineFromBefore", () => {
    for (const mate of [0, -1, -4, 1, 3, null]) {
      const after = { scoreCp: mate === null ? -120 : mateToComparableScore(mate), mate };
      expect(afterFirstMove(asLineFromBefore(after))).toEqual(after);
    }
  });

  it("mateLengthAfterMove ne renvoie une distance que si le coup mate", () => {
    expect(mateLengthAfterMove({ scoreCp: -100000, mate: 0 })).toBe(1);
    expect(mateLengthAfterMove({ scoreCp: mateToComparableScore(-2), mate: -2 })).toBe(3);
    expect(mateLengthAfterMove({ scoreCp: mateToComparableScore(2), mate: 2 })).toBeNull();
    expect(mateLengthAfterMove({ scoreCp: 50, mate: null })).toBeNull();
  });
});
