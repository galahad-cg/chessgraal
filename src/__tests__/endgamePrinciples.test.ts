import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { endgamePrincipleNote } from "../lib/endgamePrinciples";
import type { ReviewMove } from "../lib/types";

/** A single move played (`uci`) from `fen`, with Stockfish's best move (`bestUci`). */
function single(fen: string, uci: string, bestUci: string): ReviewMove[] {
  const chess = new Chess(fen);
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
  return [{
    ply: 60, moveNumber: 30, color: move.color, san: move.san, uci, bestUci, fenBefore: fen, fenAfter: chess.fen(),
    evalBefore: 0, evalAfterForMover: -150, cpLoss: 150, classification: "mistake", pv: [],
  } as ReviewMove];
}

const note = (fen: string, uci: string, bestUci: string, faulty = true) => endgamePrincipleNote(single(fen, uci, bestUci), 0, faulty);

describe("endgamePrincipleNote", () => {
  it("rappelle que le pion passé doit avancer", () => {
    expect(note("8/8/4k3/8/P7/8/5K2/8 w - - 0 1", "f2f3", "a4a5")).toBe("Finale : un pion passé pèse lourd, a5 poussait ton pion a4. Plus il avance, plus il gêne l'adversaire.");
    expect(note("8/8/4k3/8/P7/8/5K2/8 w - - 0 1", "f2f3", "a4a5", false)).toBeNull();
  });

  it("nomme la règle de Tarrasch, pour son pion passé comme pour celui de l'adversaire", () => {
    expect(note("6k1/8/8/P7/8/8/6K1/1R6 w - - 0 1", "b1b7", "b1a1")).toBe("Finale : la tour se place derrière les pions passés (règle de Tarrasch), Ra1 la mettait derrière ton pion passé a5. Derrière un pion passé, la tour garde toute sa portée.");
    expect(note("6k1/1R6/8/8/8/p7/6K1/8 w - - 0 1", "b7b3", "b7a7")).toBe("Finale : la tour se place derrière les pions passés (règle de Tarrasch), Ra7 la mettait derrière le pion passé adverse a3. Derrière un pion passé, la tour garde toute sa portée.");
    expect(note("6k1/1R6/8/8/8/p7/6K1/8 w - - 0 1", "b7a7", "b7b3")).toBeNull();
  });

  it("demande d'activer le roi, sauf avec les dames", () => {
    expect(note("8/8/8/3k4/8/8/8/K3R3 w - - 0 1", "e1e2", "a1b2")).toBe("Finale : sans dames, le roi peut s'activer, Kb2 le rapprochait du centre. Moins exposé, il aide tes pions.");
    expect(note("8/8/8/3k4/8/8/8/K3R3 w - - 0 1", "a1b1", "a1b2")).toBe("Finale : sans dames, le roi peut s'activer, Kb2 le rapprochait du centre. Moins exposé, il aide tes pions.");
    expect(note("6q1/8/8/3k4/8/8/8/K3Q3 w - - 0 1", "e1e2", "a1b2")).toBeNull();
  });

  it("rappelle l'opposition en finale de pions, pas dès qu'il reste une pièce", () => {
    const fen = "8/p7/8/3k4/8/8/P3K3/8 w - - 0 1";
    expect(note(fen, "e2f3", "e2d3")).toBe("Finale : l'opposition compte, Kd3 mettait ton roi face au sien, une case entre eux. C'est à lui de jouer, il doit céder le passage.");
    expect(note(fen, "e2f3", "e2d3", false)).toBeNull();
    // The move played also takes the opposition: nothing to reproach on that count.
    expect(note("8/p7/8/3k4/8/8/P3K3/8 w - - 0 1", "e2d3", "e2d3")).toBeNull();
    // A rook on the board: it is no longer a pawn endgame.
    expect(note("8/p7/8/3k4/8/8/P3K2R/8 w - - 0 1", "h2h3", "e2d3")).not.toContain("opposition");
  });

  it("nomme la règle du carré : pion hors d'atteinte du roi adverse, ou roi qui entre dans le carré d'un pion adverse", () => {
    expect(note("8/8/8/8/P7/8/7k/4K3 w - - 0 1", "e1e2", "a4a5")).toBe("Finale : règle du carré, a5 laissait le roi adverse hors du carré de ton pion passé. Il ne pouvait plus le rattraper.");
    expect(note("7k/8/8/p7/8/8/8/5K2 w - - 0 1", "f1f2", "f1e1")).toBe("Finale : règle du carré, Ke1 faisait entrer ton roi dans le carré du pion passé adverse a5. Il pouvait encore le rattraper.");
    // Opposing king already in the square: pushing the pawn does not put it out of reach.
    expect(note("2k5/8/8/8/P7/8/8/4K3 w - - 0 1", "e1e2", "a4a5")).toContain("pion passé pèse lourd");
  });

  it("nomme le pont de Lucena et la défense de Philidor", () => {
    const lucena = "3K4/3P4/6k1/8/8/r7/8/5R2 w - - 0 1";
    expect(note(lucena, "f1f2", "f1f4")).toBe("Finale de tours : position de Lucena, Rf4 construisait un pont avec la tour sur la 4e rangée. Le roi sort alors à l'abri des échecs.");
    // Opposing king not cut off enough (only one file of difference): this is not the Lucena position.
    expect(note("3K4/3P4/4k3/8/8/r7/8/5R2 w - - 0 1", "f1f2", "f1f4")).toBeNull();
    const philidor = "4k2r/8/8/4K3/4P3/8/8/1R6 b - - 0 1";
    expect(note(philidor, "h8h7", "h8h6")).toBe("Finale de tours : défense de Philidor, Rh6 plaçait ta tour sur ta 3e rangée. Le roi adverse ne pouvait plus avancer.");
    // The opposing king is already on the 6th rank: the rook no longer cuts anything off there.
    expect(note("4k2r/8/4K3/8/4P3/8/8/1R6 b - - 0 1", "h8h7", "h8h6")).toBeNull();
  });

  it("nomme le mauvais fou et le jeu ouvert en finale fou contre cavalier", () => {
    const bad = "8/p1p1p2k/4n3/8/8/8/1P1P1P1P/2B3K1 w - - 0 1";
    expect(note(bad, "g1f1", "d2d3")).toBe("Finale fou contre cavalier : tes pions sur la couleur du fou le gênent, d3 en faisait changer un de couleur. Le fou retrouve de l'air.");
    expect(note(bad, "d2d3", "d2d3")).toBeNull();
    const open = "6k1/p6p/4n3/4p3/3P4/8/P6P/2B3K1 w - - 0 1";
    expect(note(open, "g1f1", "d4e5")).toBe("Finale fou contre cavalier : le jeu ouvert avantage le fou, dxe5 ouvrait la position. Le fou voit loin, le cavalier avance case par case.");
    expect(note(open, "g1f1", "d4e5", false)).toBeNull();
  });

  it("se tait hors de la finale", () => {
    expect(note("r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", "b1c3", "f1b5")).toBeNull();
  });
});
