import { clearAnalyses, getAnalysis, hasValidAnalysis, loadAnalyses, removeAnalyses, saveAnalysis, type StoredAnalysis } from "../lib/analysisStore";
import type { ReviewResult } from "../lib/types";

function fakeReview(): ReviewResult {
  return {
    game: { moves: [{}], positions: ["a", "b"], headers: {} },
    moves: [{}],
    evaluationsWhitePov: [0, 20],
    whiteAccuracy: 90,
    blackAccuracy: 80,
  } as unknown as ReviewResult;
}

const entry = (gameId: string): StoredAnalysis => ({ gameId, createdAt: "2025-01-01T00:00:00Z", review: fakeReview() });

beforeEach(() => {
  localStorage.clear();
  clearAnalyses();
});

describe("analysisStore", () => {
  it("sauvegarde puis retrouve une analyse", () => {
    saveAnalysis(entry("g1"));
    expect(hasValidAnalysis("g1")).toBe(true);
    expect(getAnalysis("g1")?.review.whiteAccuracy).toBe(90);
  });

  it("recalcule à la lecture une précision enregistrée avec une ancienne formule", () => {
    const stored = entry("old");
    stored.review.moves = [
      { color: "w", evalBefore: 0, evalAfterForMover: -400, evalBeforeMate: null, evalAfterMate: null },
      { color: "w", evalBefore: 0, evalAfterForMover: 0, evalBeforeMate: null, evalAfterMate: null },
    ] as unknown as ReviewResult["moves"];
    stored.review.game.moves = [{}, {}] as unknown as ReviewResult["game"]["moves"];
    stored.review.game.positions = ["a", "b", "c"];
    saveAnalysis(stored);
    const { review } = getAnalysis("old")!;
    expect(review.whiteAccuracy).toBeLessThan(80);
    // Black played no move here: their recorded value stays.
    expect(review.blackAccuracy).toBe(80);
  });

  it("relit sur la perte de score attendu une imprécision due aux seuls centipions", () => {
    const stored = entry("won");
    // White very much winning: 300 centipawns lost cost only 2 points of expected score.
    stored.review.moves = [
      { color: "w", classification: "inaccuracy", missed: true, evalBefore: 1500, evalAfterForMover: 1200, cpLoss: 300, uci: "a2a3", bestUci: "e2e4", evalBeforeMate: null, evalAfterMate: null },
    ] as unknown as ReviewResult["moves"];
    saveAnalysis(stored);
    const [move] = getAnalysis("won")!.review.moves;
    expect(move.classification).toBe("good");
    expect(move.missed).toBeUndefined();
  });

  it("remplace l'analyse d'une même partie et place la plus récente en tête", () => {
    saveAnalysis(entry("g1"));
    saveAnalysis(entry("g2"));
    saveAnalysis(entry("g1"));
    expect(loadAnalyses().map((analysis) => analysis.gameId)).toEqual(["g1", "g2"]);
  });

  it("refuse une analyse incomplète", () => {
    const bad = { ...entry("g1"), review: { ...fakeReview(), moves: [] } };
    expect(() => saveAnalysis(bad)).toThrow();
  });

  it("ignore les entrées invalides du stockage", () => {
    localStorage.setItem("chessgraal-analyses", JSON.stringify([{ gameId: "x" }, entry("ok")]));
    expect(loadAnalyses().map((analysis) => analysis.gameId)).toEqual(["ok"]);
  });

  it("relit le stockage quand il change", () => {
    saveAnalysis(entry("g1"));
    expect(hasValidAnalysis("g1")).toBe(true);
    localStorage.removeItem("chessgraal-analyses");
    expect(hasValidAnalysis("g1")).toBe(false);
  });

  it("renvoie une copie : modifier la liste ne touche pas le cache", () => {
    saveAnalysis(entry("g1"));
    loadAnalyses().pop();
    expect(loadAnalyses()).toHaveLength(1);
  });

  it("reclasse à la lecture un coup ancien qui gardait le mat forcé", () => {
    const review = fakeReview();
    // Mate in 1 available, the move played mates in 2: formerly recorded as a missed inaccuracy.
    review.moves = [{ uci: "a2a3", bestUci: "e2e4", evalBeforeMate: 1, evalAfterMate: -1, evalAfterForMover: 99900, cpLoss: 100, classification: "inaccuracy", missed: true }] as unknown as ReviewResult["moves"];
    localStorage.setItem("chessgraal-analyses", JSON.stringify([{ ...entry("g1"), review }]));
    const [move] = getAnalysis("g1")!.review.moves;
    expect(move.classification).toBe("good");
    expect(move.cpLoss).toBe(0);
    expect(move.missed).toBeUndefined();
  });
});

describe("analysisStore : sérialisation", () => {
  it("écrit exactement le JSON de la liste complète, sauvegarde après sauvegarde et après suppression", () => {
    const expected: StoredAnalysis[] = [];
    for (const id of ["g1", "g2", "g3", "g2", "g4"]) {
      const saved = entry(id);
      saveAnalysis(saved);
      expected.splice(0, expected.length, saved, ...expected.filter((analysis) => analysis.gameId !== id));
      expect(localStorage.getItem("chessgraal-analyses")).toBe(JSON.stringify(expected));
    }
    removeAnalyses(["g3", "g1"]);
    expect(localStorage.getItem("chessgraal-analyses")).toBe(JSON.stringify(expected.filter((analysis) => analysis.gameId !== "g3" && analysis.gameId !== "g1")));
    removeAnalyses(["g2", "g4"]);
    expect(localStorage.getItem("chessgraal-analyses")).toBe("[]");
  });
});
