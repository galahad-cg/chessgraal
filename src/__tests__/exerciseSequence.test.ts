import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import {
  parseUci,
  applyUci,
  isForcedMateSequence,
  getRemainingMateMoves,
  getNextOpponentMove,
} from "../lib/exerciseSequence";
import type { EngineEval } from "../lib/types";

function mockEval(scoreCp: number, pv: string[] = [], mate: number | null = null): EngineEval {
  return { scoreCp, mate, pv, depth: 10 };
}

describe("exerciseSequence", () => {
  describe("parseUci", () => {
    it("décompose un coup classique", () => {
      expect(parseUci("e2e4")).toEqual({ from: "e2", to: "e4", promotion: undefined });
    });

    it("décompose une promotion", () => {
      expect(parseUci("e7e8q")).toEqual({ from: "e7", to: "e8", promotion: "q" });
    });
  });

  describe("applyUci", () => {
    it("joue un coup légal", () => {
      const chess = new Chess();
      const move = applyUci(chess, "e2e4");
      expect(move).not.toBeNull();
      expect(move?.san).toBe("e4");
      expect(chess.fen()).toContain("4P3");
    });

    it("renvoie null pour un coup illégal sans planter", () => {
      const chess = new Chess();
      const move = applyUci(chess, "e2e5");
      expect(move).toBeNull();
    });
  });

  describe("isForcedMateSequence", () => {
    it("détecte un mat forcé quand la référence annonce un mat positif", () => {
      const ref = mockEval(10000, ["d1h5"], 2);
      const cand = mockEval(-10000, ["g7g6"], -1);
      expect(isForcedMateSequence(ref, cand)).toBe(true);
    });

    it("détecte un mat forcé quand candidate annonce un mat négatif (adversaire maté)", () => {
      const ref = mockEval(500, ["d1h5"], null);
      const cand = mockEval(-10000, ["g7g6"], -2);
      expect(isForcedMateSequence(ref, cand)).toBe(true);
    });

    it("détecte un mat forcé lointain (ex: mat en 11) connu de l'analyse initiale même si la réévaluation locale n'a pas mate", () => {
      const ref = mockEval(1500, ["d1h5"], null);
      const cand = mockEval(-1400, ["g7g6"], null);
      // Reported case (forced mate in 11)
      expect(isForcedMateSequence(ref, cand, 11)).toBe(true);
    });

    it("renvoie false pour une position sans mat forcé", () => {
      const ref = mockEval(150, ["e2e4"], null);
      const cand = mockEval(-120, ["e7e5"], null);
      expect(isForcedMateSequence(ref, cand, null)).toBe(false);
    });
  });

  describe("getRemainingMateMoves", () => {
    it("calcule les coups restants depuis candidate.mate", () => {
      const cand = mockEval(-10000, [], -2);
      expect(getRemainingMateMoves(cand)).toBe(2);
    });

    it("calcule les coups restants depuis reference.mate si candidate n'a pas de mat explicite", () => {
      const ref = mockEval(10000, [], 3);
      const cand = mockEval(-10000, [], null);
      expect(getRemainingMateMoves(cand, ref)).toBe(2);
    });

    it("calcule les coups restants depuis knownBeforeMate (ex: mat en 11 -> reste 10)", () => {
      const ref = mockEval(2000, [], null);
      const cand = mockEval(-2000, [], null);
      expect(getRemainingMateMoves(cand, ref, 11)).toBe(10);
    });

    it("renvoie null pour un mat en 1 de référence sans mat sur le candidat", () => {
      const ref = mockEval(10000, [], 1);
      const cand = mockEval(-10000, [], null);
      expect(getRemainingMateMoves(cand, ref)).toBeNull();
      expect(getRemainingMateMoves(cand, ref, 1)).toBeNull();
    });

    it("renvoie 0 quand le candidat est déjà mat (mate 0)", () => {
      expect(getRemainingMateMoves(mockEval(-10000, [], 0))).toBe(0);
    });

    it("renvoie null sans mat", () => {
      const cand = mockEval(100, [], null);
      expect(getRemainingMateMoves(cand)).toBeNull();
    });
  });

  describe("getNextOpponentMove", () => {
    it("utilise le coup de la PV si légal", () => {
      const chess = new Chess("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
      const cand = mockEval(-50, ["e7e5", "g1f3"], -2);
      const reply = getNextOpponentMove(cand, chess);
      expect(reply).not.toBeNull();
      expect(reply?.uci).toBe("e7e5");
      expect(reply?.san).toBe("e5");
      expect(reply?.captured).toBe(false);
    });

    it("utilise le fallbackUci issu de l'analyse initiale si la réévaluation locale n'a pas de coup dans la PV", () => {
      const chess = new Chess("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
      const cand = mockEval(-50, [], null);
      const reply = getNextOpponentMove(cand, chess, "e7e5");
      expect(reply).not.toBeNull();
      expect(reply?.uci).toBe("e7e5");
      expect(reply?.san).toBe("e5");
    });

    it("utilise un repli légal si la PV et le fallback sont invalides", () => {
      const chess = new Chess("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
      const cand = mockEval(-50, ["invalidUci"], null);
      const reply = getNextOpponentMove(cand, chess, "invalidAlso");
      expect(reply).not.toBeNull();
      expect(reply?.san).toBeDefined();
    });

    it("signale une capture jouée par l'adversaire", () => {
      const chess = new Chess("4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1");
      const reply = getNextOpponentMove(mockEval(0, ["d5e4"]), chess);
      expect(reply?.uci).toBe("d5e4");
      expect(reply?.captured).toBe(true);
    });

    it("ne modifie pas la position fournie en testant la PV", () => {
      const chess = new Chess("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
      const fen = chess.fen();
      getNextOpponentMove(mockEval(-50, ["e7e5"], -2), chess);
      expect(chess.fen()).toBe(fen);
    });

    it("renvoie null en cas de pat", () => {
      const chess = new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
      expect(chess.isStalemate()).toBe(true);
      expect(getNextOpponentMove(mockEval(0, []), chess)).toBeNull();
    });

    it("renvoie null si la position est déjà échec et mat", () => {
      const chess = new Chess("r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4");
      expect(chess.isCheckmate()).toBe(true);
      const cand = mockEval(0, [], 0);
      expect(getNextOpponentMove(cand, chess)).toBeNull();
    });
  });
});
