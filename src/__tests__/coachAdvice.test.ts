import { beforeEach, describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { adviceFor, illustratedPrinciples, resetAdvice } from "../lib/coachAdvice";
import { resetPicks } from "../lib/hints/core";

// Plays the moves (SAN) and returns [position before, uci] of the last one.
function last(moves: string[]) {
  const chess = new Chess();
  let fenBefore = chess.fen();
  let uci = "";
  for (const san of moves) {
    fenBefore = chess.fen();
    const move = chess.move(san);
    uci = move.from + move.to + (move.promotion ?? "");
  }
  return { fen: fenBefore, uci };
}

// Looks for a variant of the position that passes the frequency gate: we vary the move number (no effect on play).
function adviceSomewhere(fen: string, uci: string) {
  for (let fullmove = 1; fullmove <= 12; fullmove++) {
    resetAdvice();
    const parts = fen.split(" ");
    parts[5] = String(Math.max(fullmove, Number(parts[5])));
    const text = adviceFor(parts.join(" "), uci);
    if (text) return text;
  }
  return null;
}

describe("coachAdvice", () => {
  beforeEach(() => { resetAdvice(); resetPicks(); });

  it("donne le même conseil (ou l'absence de conseil) pour la même position", () => {
    const { fen, uci } = last(["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "O-O"]);
    const first = adviceFor(fen, uci);
    expect(adviceFor(fen, uci)).toBe(first);
    expect(adviceFor(fen, uci)).toBe(first);
  });

  it("ne dit rien d'un coup qui n'illustre aucun principe", () => {
    const { fen, uci } = last(["e4", "e5", "a3"]);
    expect(adviceFor(fen, uci)).toBeNull();
  });

  it("n'est jamais un chiffre moteur et reste une ou deux phrases", () => {
    const { fen, uci } = last(["e4", "e5", "Nf3", "Nc6", "Nc3"]);
    const text = adviceSomewhere(fen, uci);
    if (text) {
      expect(text).not.toMatch(/\d+[,.]\d+ pion|centipion|cp/i);
      expect(text.length).toBeLessThan(140);
    }
  });

  it("ne répète pas un même principe tant que d'autres conseils n'ont pas été donnés", () => {
    const given: string[] = [];
    const positions = [
      last(["e4", "e5", "Nf3"]), last(["d4", "d5", "Nf3"]), last(["c4", "e5", "Nc3"]), last(["Nf3", "d5", "Nc3"]),
      last(["e4", "c5", "Nf3"]), last(["d4", "Nf6", "Nc3"]), last(["e4", "e6", "Nf3"]), last(["d4", "d6", "Nf3"]),
    ];
    for (const { fen, uci } of positions) {
      const text = adviceFor(fen, uci);
      if (text) given.push(text);
    }
    // No identical advice twice in a row.
    given.forEach((text, index) => { if (index) expect(text).not.toBe(given[index - 1]); });
  });

  it("reconnaît développement, centre, roque et roque à venir en ouverture", () => {
    const develop = last(["e4", "e5", "Nf3"]);
    expect(illustratedPrinciples(develop.fen, develop.uci)).toContain("develop");
    const center = last(["e4"]);
    expect(illustratedPrinciples(center.fen, center.uci)).toContain("center");
    const castle = last(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"]);
    expect(illustratedPrinciples(castle.fen, castle.uci)).toContain("castled");
    const soon = last(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "d3", "Nf6", "Nc3", "d6", "Be3"]);
    expect(illustratedPrinciples(soon.fen, soon.uci)).toContain("castle-soon");
  });

  it("reconnaît la tour sur colonne ouverte, le roi actif et le pion passé", () => {
    expect(illustratedPrinciples("r2qk2r/pp3ppp/2n1bn2/8/8/2N1BN2/PP3PPP/R3K2R w - - 0 15", "a1d1")).toContain("open-file");
    expect(illustratedPrinciples("8/5pk1/6p1/8/8/6P1/5PK1/8 w - - 0 40", "g2f3")).toContain("king-active");
    expect(illustratedPrinciples("8/8/4k3/8/8/3K4/4P3/8 w - - 0 40", "e2e4")).toContain("passed-pawn");
  });

  it("reconnaît l'opposition et la règle du carré, seulement en finale de rois et de pions", () => {
    const pawns = "8/p7/8/3k4/8/8/P3K3/8 w - - 0 40";
    expect(illustratedPrinciples(pawns, "e2d3")).toContain("opposition");
    expect(illustratedPrinciples(pawns, "e2e3")).not.toContain("opposition");
    // An extra rook: no longer a pawn endgame.
    expect(illustratedPrinciples("8/p7/8/3k4/8/8/P3K2R/8 w - - 0 40", "e2d3")).not.toContain("opposition");
    // Passed pawn that the distant opposing king no longer catches; not when it is inside the square.
    expect(illustratedPrinciples("8/8/8/8/P7/8/7k/4K3 w - - 0 40", "a4a5")).toContain("square-rule");
    expect(illustratedPrinciples("2k5/8/8/8/P7/8/8/4K3 w - - 0 40", "a4a5")).not.toContain("square-rule");
    // The king enters the square of the opposing passed pawn (black a5); not with a move that does not enter it.
    expect(illustratedPrinciples("7k/8/8/p7/8/8/8/5K2 w - - 0 40", "f1e1")).toContain("square-rule");
    expect(illustratedPrinciples("7k/8/8/p7/8/8/8/5K2 w - - 0 40", "f1f2")).not.toContain("square-rule");
  });

  it("reconnaît le pont de Lucena et la défense de Philidor", () => {
    const lucena = "3K4/3P4/6k1/8/8/r7/8/5R2 w - - 0 40";
    expect(illustratedPrinciples(lucena, "f1f4")).toContain("lucena");
    expect(illustratedPrinciples(lucena, "f1f2")).not.toContain("lucena");
    expect(illustratedPrinciples("3K4/3P4/4k3/8/8/r7/8/5R2 w - - 0 40", "f1f4")).not.toContain("lucena");
    const philidor = "4k2r/8/8/4K3/4P3/8/8/1R6 b - - 0 40";
    expect(illustratedPrinciples(philidor, "h8h6")).toContain("philidor");
    expect(illustratedPrinciples(philidor, "h8h7")).not.toContain("philidor");
    expect(illustratedPrinciples("4k2r/8/4K3/8/4P3/8/8/1R6 b - - 0 40", "h8h6")).not.toContain("philidor");
  });

  it("reconnaît le mauvais fou et le jeu ouvert en finale fou contre cavalier", () => {
    // White pawns b2, d2, f2, h2 on the dark squares like the c1 bishop: d3 changes the colour of one of them.
    const bad = "8/p1p1p2k/4n3/8/8/8/1P1P1P1P/2B3K1 w - - 0 30";
    expect(illustratedPrinciples(bad, "d2d3")).toContain("bad-bishop");
    expect(illustratedPrinciples(bad, "b2b4")).not.toContain("bad-bishop");
    expect(illustratedPrinciples("8/p1p1p2k/4b3/8/8/8/1P1P1P1P/2B3K1 w - - 0 30", "d2d3")).not.toContain("bad-bishop");
    // Pawn capture with pawns on both sides; not a piece move.
    const open = "6k1/p6p/4n3/4p3/3P4/8/P6P/2B3K1 w - - 0 30";
    expect(illustratedPrinciples(open, "d4e5")).toContain("bishop-open");
    expect(illustratedPrinciples(open, "c1e3")).not.toContain("bishop-open");
    // The pawns on the knight's side are not targeted: it is up to the bishop's side to open.
    expect(illustratedPrinciples("6k1/p6p/4n3/3Pp3/8/8/P6P/2B3K1 b - - 0 30", "e5e4")).not.toContain("bishop-open");
  });

  it("reconnaît les plans du milieu de partie : avant-poste, cavalier du bord, 7e rangée, tours doublées", () => {
    // Knight on d5 supported by e4: outpost as long as no black pawn (c or e) can chase it away.
    expect(illustratedPrinciples("3qk3/8/8/8/4P3/2N5/8/3QK3 w - - 0 20", "c3d5")).toContain("outpost");
    expect(illustratedPrinciples("3qk3/2p5/8/8/4P3/2N5/8/3QK3 w - - 0 20", "c3d5")).not.toContain("outpost");
    expect(illustratedPrinciples("3qk3/8/8/8/4P3/2N5/8/3QK3 w - - 0 20", "c3e2")).not.toContain("outpost");
    expect(illustratedPrinciples("3qk3/8/2n5/4p3/8/8/8/3QK3 b - - 0 20", "c6d4")).toContain("outpost");
    // Rim knight (2 to 4 squares) brought back towards the centre; not in the opening (development takes care of it).
    expect(illustratedPrinciples("3qk3/8/8/8/8/8/8/N2QK3 w - - 0 20", "a1c2")).toContain("rim-knight");
    expect(illustratedPrinciples("3qk3/8/8/8/8/8/8/N2QK3 w - - 0 8", "a1c2")).not.toContain("rim-knight");
    // Rook on the 7th rank: only with an opposing pawn on the rank and the opposing king on the last one.
    expect(illustratedPrinciples("3qk3/1p6/8/8/8/8/8/R2QK3 w - - 0 20", "a1a7")).toContain("seventh-rank");
    expect(illustratedPrinciples("3q4/1p2k3/8/8/8/8/8/R2QK3 w - - 0 20", "a1a7")).not.toContain("seventh-rank");
    // Doubled rooks: the second rook joins the first one's file, which none of one's own pawns blocks.
    expect(illustratedPrinciples("3qk3/8/8/8/R7/8/7R/4K3 w - - 0 20", "h2a2")).toContain("doubled-rooks");
    expect(illustratedPrinciples("3qk3/8/8/8/R7/P7/7R/4K3 w - - 0 20", "h2a2")).not.toContain("doubled-rooks");
  });

  it("ne reconnaît rien sur un coup banal ou une capture de développement", () => {
    const banal = last(["e4", "e5", "a3"]);
    expect(illustratedPrinciples(banal.fen, banal.uci)).toEqual([]);
    const capture = last(["e4", "d5", "exd5"]);
    expect(illustratedPrinciples(capture.fen, capture.uci)).not.toContain("develop");
  });

  it("donne un texte dans la langue active quand le principe passe la porte", () => {
    const { fen, uci } = last(["e4", "e5", "Nf3"]);
    const text = adviceSomewhere(fen, uci);
    if (text) expect(text).toMatch(/pièce|piece/i);
  });

  it("ne plante pas sur un coup ou une position invalide", () => {
    expect(adviceFor("n'importe quoi", "e2e4")).toBeNull();
    expect(adviceFor(new Chess().fen(), "e7e5")).toBeNull();
  });
});
