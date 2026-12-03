import { Chess } from "chess.js";
import { annotatedPgn } from "../lib/pgnExport";
import { lichessGamesUrl } from "../lib/lichess";
import type { ReviewMove, ReviewResult } from "../lib/types";

function move(partial: Partial<ReviewMove>): ReviewMove {
  return {
    ply: 1, moveNumber: 1, color: "w", san: "e4", uci: "e2e4", fenBefore: "", fenAfter: "",
    evalBefore: 0, evalAfterForMover: 0, cpLoss: 0, classification: "best", pv: [], tacticalMotifs: [],
    ...partial,
  } as ReviewMove;
}

describe("annotatedPgn", () => {
  const review = {
    game: { headers: { White: "A", Black: "B", Result: "1-0" }, moves: [], positions: [] },
    moves: [
      move({ ply: 1, san: "e4" }),
      move({ ply: 2, color: "b", san: "e5", classification: "inaccuracy", bestSan: "c5" }),
      move({ ply: 3, moveNumber: 2, san: "Qh5", classification: "blunder", bestSan: "Nf3", evalAfterMate: 3 }),
    ],
    evaluationsWhitePov: [0, 25, 40, -120],
    whiteAccuracy: 0,
    blackAccuracy: 0,
  } as unknown as ReviewResult;

  it("produit un PGN que chess.js relit, avec les mêmes coups", () => {
    const chess = new Chess();
    chess.loadPgn(annotatedPgn(review));
    expect(chess.history()).toEqual(["e4", "e5", "Qh5"]);
    expect(chess.getHeaders().Black).toBe("B");
  });

  it("ajoute évaluations, NAG et meilleur coup", () => {
    const text = annotatedPgn(review);
    expect(text).toContain("e4 { [%eval 0.25] }");
    expect(text).toContain("1... e5 $6 { [%eval 0.40]");
    expect(text).toContain("meilleur coup : c5");
    expect(text).toContain("$4");
  });

  it("reprend les notes personnelles, la note sur la partie avant le premier coup", () => {
    const text = annotatedPgn(review, { 0: "Partie {rapide}", 2: "Je voulais\njouer c5" });
    expect(text).toContain("{ Partie rapide } 1. e4");
    expect(text).toContain("meilleur coup : c5 Je voulais jouer c5 }");
    const chess = new Chess();
    chess.loadPgn(text);
    expect(chess.history()).toEqual(["e4", "e5", "Qh5"]);
  });

  it("annonce le mat du point de vue des Blancs", () => {
    // After Qh5 (White), the side to move (Black) announces a mate in 3: the sign is inverted for White.
    expect(annotatedPgn(review)).toContain("[%eval #-3]");
  });

  it("termine par le résultat", () => {
    expect(annotatedPgn(review).trim().endsWith("1-0")).toBe(true);
  });
});

describe("lichessGamesUrl", () => {
  it("encode la période et inclut le dernier jour", () => {
    const url = new URL(lichessGamesUrl("Magnus", "2025-01-01", "2025-01-31"));
    expect(url.pathname).toBe("/api/games/user/Magnus");
    expect(url.searchParams.get("since")).toBe(String(Date.parse("2025-01-01T00:00:00Z")));
    expect(url.searchParams.get("until")).toBe(String(Date.parse("2025-02-01T00:00:00Z")));
  });

  it("refuse un pseudo ou une période invalides", () => {
    expect(() => lichessGamesUrl("a/b", "2025-01-01", "2025-01-02")).toThrow();
    expect(() => lichessGamesUrl("magnus", "2025-02-01", "2025-01-01")).toThrow();
  });
});
