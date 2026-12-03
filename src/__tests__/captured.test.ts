import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { capturedPiecesFromFen, getCapturedPieces } from "../lib/captured";
import { parsePgn } from "../lib/pgn";
import type { ReviewResult } from "../lib/types";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("capturedPiecesFromFen", () => {
  it("ne signale aucune capture dans la position de départ", () => {
    expect(capturedPiecesFromFen(START)).toEqual({ w: [], b: [] });
  });

  it("déduit les pièces prises par chaque camp, dans l'ordre dame, tour, fou, cavalier, pion", () => {
    // Black is missing a rook and a pawn; White is missing a knight.
    const fen = "1nbqkbnr/pp1ppppp/8/8/8/8/PPPPPPPP/R1BQKBNR w KQk - 0 1";
    expect(capturedPiecesFromFen(fen)).toEqual({ w: ["r", "p"], b: ["n"] });
  });

  it("compte deux pions et une tour pris par les Blancs", () => {
    const fen = "1nbqkbnr/pp2pppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQk - 0 1";
    expect(capturedPiecesFromFen(fen).w).toEqual(["r", "p", "p"]);
  });

  it("ne compte pas comme capturé un pion devenu dame", () => {
    // White has a second queen (promotion): the missing pawn was not captured.
    const fen = "rnbqkbnr/pppppppp/8/8/8/8/1PPPPPPP/QNBQKBNR w Kkq - 0 1";
    const captured = capturedPiecesFromFen(fen);
    expect(captured.b).toEqual(["r"]);
    expect(captured.w).toEqual([]);
  });

  it("ignore les chiffres, le trait et les champs suivants de la FEN", () => {
    expect(capturedPiecesFromFen("4k3/8/8/8/8/8/8/4K3 b - - 0 40").w).toHaveLength(15);
  });
});

// Old version of getCapturedPieces (replaying everything at each call), reference for the equivalence.
function referenceCaptured(result: ReviewResult, plies: number, continuation: string[] = []) {
  const captured: { w: string[]; b: string[] } = { w: [], b: [] };
  const initialFen = result.game.positions[0];
  const chess = initialFen ? new Chess(initialFen) : new Chess();
  for (const uci of [...result.game.moves.slice(0, plies).map((move) => move.uci), ...continuation]) {
    const played = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (!played) throw new Error(`Impossible de rejouer le coup ${uci}`);
    if (played.captured && played.captured !== "k") captured[played.color].push(played.captured);
  }
  return captured;
}

describe("getCapturedPieces", () => {
  // Random game that favours captures, to get many of them (including possible promotions and en passant captures).
  let seed = 4242;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const play = new Chess();
  while (play.history().length < 140 && !play.isGameOver()) {
    const moves = play.moves({ verbose: true });
    const captures = moves.filter((move) => move.captured);
    const pool = captures.length && random() < 0.6 ? captures : moves;
    play.move(pool[Math.floor(random() * pool.length)]);
  }
  const result = () => ({ game: parsePgn(play.pgn()) }) as unknown as ReviewResult;

  it("rend exactement les prises de l'ancienne version, dans n'importe quel ordre d'appel", () => {
    const review = result();
    const total = review.game.moves.length;
    expect(referenceCaptured(review, total).w.length + referenceCaptured(review, total).b.length).toBeGreaterThan(5);
    for (const plies of [total, 3, 0, 40, 41, 39, total + 10, -1, -5, 1, Infinity]) {
      expect([plies, getCapturedPieces(review, plies)]).toEqual([plies, referenceCaptured(review, plies)]);
    }
  });

  it("rend exactement les prises de l'ancienne version avec une variante, même sans FEN enregistrée", () => {
    for (const review of [result(), (() => { const r = result(); r.game.positions = r.game.positions.slice(0, 1); return r; })()]) {
      for (const plies of [0, 10, 25, 26]) {
        const fen = new Chess();
        for (const move of review.game.moves.slice(0, plies)) fen.move(move.uci);
        const line: string[] = [];
        const branch = new Chess(fen.fen());
        for (let i = 0; i < 6 && !branch.isGameOver(); i++) {
          const moves = branch.moves({ verbose: true });
          const move = moves.find((m) => m.captured) ?? moves[0];
          branch.move(move);
          line.push(move.lan);
        }
        expect(getCapturedPieces(review, plies, line)).toEqual(referenceCaptured(review, plies, line));
      }
    }
  });

  it("lève la même erreur sur un coup illégal", () => {
    const review = result();
    expect(() => getCapturedPieces(review, 4, ["a1a8"])).toThrow();
    expect(() => referenceCaptured(review, 4, ["a1a8"])).toThrow();
  });
});
