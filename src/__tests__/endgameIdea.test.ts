import { describe, expect, it } from "vitest";
import data from "../data/puzzles.json";
import { puzzleToMove } from "../lib/puzzles";
import { motifLesson, solvedThemes } from "../lib/tacticThemes";
import { solutionExplanation } from "../lib/hints";

const say = (fen: string, ...line: string[]) => solutionExplanation(fen, line[0], line);

describe("idée d'une finale", () => {
  it("dit le passage en finale de pions et le pion que le roi ne rattrape pas", () => {
    expect(say("8/p7/1p6/1r5R/1k4K1/7P/8/8 w - - 0 75", "h5b5", "b4b5", "h3h4", "a7a5", "h4h5")).toContain("passe en finale de pions, où son roi ne rattrape pas ton pion h3");
  });

  it("compte les pions de plus quand les dernières pièces sont parties", () => {
    expect(say("8/5k2/8/3rKP2/5P2/8/8/8 w - - 0 70", "e5d5", "f7f6", "d5e4")).toContain("passe en finale de pions, avec 2 pions de plus");
  });

  it("nomme l'opposition, tout de suite ou plus loin, quand elle oblige son roi à s'écarter", () => {
    expect(say("8/8/1p6/1P6/3k1P2/8/3p4/3K4 w - - 2 63", "d1d2", "d4e4", "d2c3")).toContain("prend l’opposition, son roi doit céder le passage");
    expect(say("8/8/7p/1p2k3/1Pp4P/2P1K3/8/8 b - - 0 44", "h6h5", "e3f3", "e5f5")).toContain("ensuite Kf5 prend l’opposition");
  });

  it("n'appelle pas opposition deux rois côte à côte par hasard", () => {
    const text = say("8/8/8/1p1k4/pK3p2/P4P2/1P6/8 b - - 4 55", "d5d4", "b4b5", "d4e3", "b5a4", "e3f3", "b2b4", "f3e4");
    expect(text).not.toContain("opposition");
    expect(text).toContain("le roi va chercher le pion f3");
  });

  it("reconnaît une percée et la règle du carré", () => {
    expect(say("8/2B2p2/k1p1p1pp/P1Pp3P/3P2P1/4PP2/r7/5K2 w - - 0 40", "g4g5", "h6g5", "h5h6", "a2a1", "f1g2")).toContain("percée, qui crée un pion passé en h6");
    expect(say("6k1/6pp/8/4p3/3p4/2pK4/P5PP/8 w - - 0 37", "a2a4", "e5e4", "d3c2")).toContain("que son roi ne rattrape plus");
  });

  it("ne parle pas de finale au milieu de la partie", () => {
    expect(say("r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", "f1b5", "a7a6", "b5c6", "d7c6") ?? "").not.toMatch(/finale|opposition|percée/);
  });
});

describe("à retenir d'une finale", () => {
  const endgames = (data as [string, string, string, number, string][]).filter((row) => row[4] === "endgame")
    .map(([id, fen, moves, rating]) => puzzleToMove({ id, fen, moves: moves.split(" "), rating, theme: "endgame" })!);
  const puzzle = (id: string) => endgames.find((move) => move.puzzle?.id === id)!;
  // `before`: the position with the opponent's move `setup` still to play.
  const lesson = (before: string, ...moves: string[]) => motifLesson(puzzleToMove({ id: "t", fen: before, moves, rating: 1200, theme: "endgame" })!);

  it("suit l'idée du coup : opposition, règle du carré, finale de pions", () => {
    expect(lesson("8/8/1p6/1P6/4kP2/8/3p4/3K4 b - - 1 62", "e4d4", "d1d2", "d4e4", "d2c3")).toContain("Opposition : les deux rois se font face");
    expect(lesson("5k2/6pp/8/4p3/3p4/2pK4/P5PP/8 b - - 0 36", "f8g8", "a2a4", "e5e4", "d3c2")).toContain("Règle du carré : trace le carré du pion jusqu’à");
    expect(motifLesson(puzzle("0CnxQ"))).toContain("évalue la finale de pions");
    expect(motifLesson(puzzle("0o5jH"))).toContain("Une percée donne un pion");
  });

  it("garde l'idée de la tactique quand la finale ne vient que plus loin", () => {
    const later = endgames.filter((move) => solvedThemes(move)[1] === "hanging" && /plus loin|ensuite/.test(solutionExplanation(move.fenBefore, move.bestUci!, move.pv) ?? ""));
    expect(later.length).toBeGreaterThan(0);
    for (const move of later) expect(motifLesson(move)).toContain("Compte attaquants et défenseurs");
  });

  it("parle des échecs quand une pièce les enchaîne, et du roi quand il marche", () => {
    expect(lesson("8/8/8/6P1/4p2R/5k2/1r6/5K2 w - - 0 60", "f1e1", "b2b1", "e1d2", "b1b2")).toContain("regarde d’abord tous les échecs");
    expect(lesson("8/8/8/2p1p3/2N2k2/5p2/5K2/8 w - - 0 57", "f2f1", "f4e4")).toContain("le roi est une pièce active");
  });
});
