import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import data from "../data/puzzles.json";
import { setActiveLanguage } from "../i18n";
import { ENDGAME_NOTE_KEYS, endgameNote } from "../lib/endgameNotes";
import { solutionExplanation } from "../lib/hints";
import { puzzleToMove } from "../lib/puzzles";

const puzzles = (data as [string, string, string, number, string][]).filter((row) => row[4] === "endgame")
  .map(([id, fen, moves, rating]) => puzzleToMove({ id, fen, moves: moves.split(" "), rating, theme: "endgame" })!);
const noted = puzzles.filter((move) => endgameNote(move.fenBefore, move.bestUci!));

describe("explications écrites des finales", () => {
  it("correspondent chacune à la solution d'un problème de la banque", () => {
    expect(noted).toHaveLength(ENDGAME_NOTE_KEYS.length);
  });

  it("remplacent les raisons, pas le coup ni la prise", () => {
    const move = puzzles.find((puzzle) => puzzle.puzzle?.id === "0T3OF")!;
    expect(solutionExplanation(move.fenBefore, move.bestUci!, move.pv)).toBe("fxe4 pour échanger les pions : après la reprise, ton roi vient en e6 et le sien doit reculer.");
  });

  it("ne placent un pion que là où il y en a un, dans la solution ou au départ", () => {
    const wrong: string[] = [];
    for (const language of ["fr", "en"] as const) {
      setActiveLanguage(language);
      for (const move of noted) {
        const note = endgameNote(move.fenBefore, move.bestUci!)!;
        const chess = new Chess(move.fenBefore);
        const boards = [move.fenBefore, ...move.pv.map((uci) => { chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return chess.fen(); })].map((fen) => new Chess(fen));
        const squares = [...note.matchAll(/(?:pion(?: passé)?(?: en)?|pawn on) ([a-h][1-8])/g)].map((match) => match[1]);
        for (const square of squares) if (!boards.some((board) => board.get(square as "a1")?.type === "p")) wrong.push(`${move.puzzle!.id} ${square}`);
      }
    }
    setActiveLanguage("fr");
    expect(wrong).toEqual([]);
  });
});
