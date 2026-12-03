import { describe, it, expect } from "vitest";
import { ACCEPTABLE_LOSS_CP, compareCandidate } from "../lib/exerciseCompare";
import type { EngineEval } from "../lib/types";

function evaluation(scoreCp: number, pv: string[], mate: number | null = null): EngineEval {
  return { scoreCp, mate, pv, depth: 10 } as unknown as EngineEval;
}

describe("compareCandidate", () => {
  it("accepte le coup recommandé par l'analyse même si la réévaluation le classe un peu moins bien", () => {
    // Reported case: reference recomputed at -4.22, position after Rxc7 at -4.74 for the player (loss of 0.52).
    const reference = evaluation(-422, ["f6f2", "c7c8"]);
    const candidate = evaluation(474, ["g1f2"]);
    const result = compareCandidate(reference, candidate, "c1c7", "c1c7");
    expect(result.lossCp).toBe(52);
    expect(result.lossCp).toBeGreaterThan(ACCEPTABLE_LOSS_CP);
    expect(result.isBest).toBe(true);
    expect(result.acceptable).toBe(true);
    // Without the recorded reference move, this same move was refused (behaviour fixed).
    expect(compareCandidate(reference, candidate, "c1c7").acceptable).toBe(false);
  });

  it("refuse un autre coup qui dépasse la tolérance quand ce n'est pas le coup recommandé", () => {
    const reference = evaluation(-422, ["f6f2"]);
    const candidate = evaluation(474, ["g1f2"]);
    const result = compareCandidate(reference, candidate, "a1a2", "c1c7");
    expect(result.isBest).toBe(false);
    expect(result.acceptable).toBe(false);
  });

  it("accepte toujours le premier choix de la réévaluation", () => {
    const reference = evaluation(100, ["e2e4"]);
    const candidate = evaluation(-20, ["e7e5"]);
    expect(compareCandidate(reference, candidate, "e2e4", undefined).acceptable).toBe(true);
    expect(compareCandidate(reference, candidate, "e2e4", null).isBest).toBe(true);
  });

  it("accepte un coup dans la tolérance", () => {
    const reference = evaluation(100, ["e2e4"]);
    const candidate = evaluation(-70, ["e7e5"]); // the player is at +0.70: loss of 0.30
    const result = compareCandidate(reference, candidate, "d2d4", "e2e4");
    expect(result.lossCp).toBe(30);
    expect(result.acceptable).toBe(true);
  });

  it("n'applique pas le seuil en centipions quand un mat intervient", () => {
    const reference = evaluation(100, ["e2e4"], 3);
    const candidate = evaluation(-90, ["e7e5"]);
    expect(compareCandidate(reference, candidate, "d2d4", "e2e4").acceptable).toBe(false);
    const withMateOnCandidate = evaluation(-90, ["e7e5"], -5);
    expect(compareCandidate(evaluation(100, ["e2e4"]), withMateOnCandidate, "d2d4", "e2e4").acceptable).toBe(false);
  });

  it("accepte un autre mat aussi court que la référence ou plus court", () => {
    const reference = evaluation(10000, ["e2e4"], 3);
    expect(compareCandidate(reference, evaluation(-10000, [], -2), "d2d4", "e2e4").keepsForcedMate).toBe(true);
    expect(compareCandidate(reference, evaluation(-10000, [], -2), "d2d4", "e2e4").acceptable).toBe(true);
    expect(compareCandidate(reference, evaluation(-10000, [], -4), "d2d4", "e2e4").acceptable).toBe(false);
  });

  it("garde le coup recommandé accepté même quand un mat est en jeu", () => {
    const reference = evaluation(10000, ["f1f7"], 2);
    const candidate = evaluation(-300, ["g8h8"]);
    expect(compareCandidate(reference, candidate, "d1d8", "d1d8").acceptable).toBe(true);
  });

  it("traite un mat immédiat (mate 0) comme un mat en 1", () => {
    const reference = evaluation(10000, ["d1h5"], 1);
    const mateNow = evaluation(-10000, [], 0);
    const result = compareCandidate(reference, mateNow, "a1a8", "d1h5");
    expect(result.keepsForcedMate).toBe(true);
    expect(result.acceptable).toBe(true);
  });

  it("refuse un mat plus long que la référence même s'il est valide", () => {
    const reference = evaluation(10000, ["d1h5"], 2);
    const slower = evaluation(-10000, [], -2); // mate in 3 for the player
    const result = compareCandidate(reference, slower, "a1a2", "d1h5");
    expect(result.keepsForcedMate).toBe(false);
    expect(result.acceptable).toBe(false);
  });

  it("ne considère pas un mat subi (mate > 0 après le coup) comme un mat conservé", () => {
    const reference = evaluation(10000, ["d1h5"], 2);
    const blunder = evaluation(10000, [], 1); // the opponent mates on the next move
    const result = compareCandidate(reference, blunder, "a1a2", "d1h5");
    expect(result.keepsForcedMate).toBe(false);
    expect(result.acceptable).toBe(false);
  });

  it("ne confond pas deux promotions différentes", () => {
    const reference = evaluation(200, ["a7a8q"]);
    const candidate = evaluation(-100, ["h8g7"]);
    expect(compareCandidate(reference, candidate, "a7a8r", "a7a8q").isBest).toBe(false);
    expect(compareCandidate(reference, candidate, "a7a8q", "a7a8q").isBest).toBe(true);
  });
});
