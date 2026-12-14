import { Chess } from "chess.js";
import { fenPositionKey } from "./openings";

export type LineMove = { san: string; uci: string; number: string | null; fen: string; before: string };

/** Moves that link two successive positions; an impossible jump (edited position) cuts the list. */
export function lineMoves(fens: string[]): LineMove[] {
  const moves: LineMove[] = [];
  for (let i = 1; i < fens.length; i += 1) {
    try {
      const before = new Chess(fens[i - 1]);
      const target = fenPositionKey(fens[i]);
      const move = before.moves({ verbose: true }).find((candidate) => fenPositionKey(candidate.after) === target);
      if (!move) break;
      const white = before.turn() === "w";
      const full = Number(fens[i - 1].split(" ")[5]) || 1;
      moves.push({ san: move.san, uci: move.from + move.to + (move.promotion ?? ""), number: white ? `${full}.` : i === 1 ? `${full}…` : null, fen: fens[i], before: fens[i - 1] });
    } catch {
      break;
    }
  }
  return moves;
}
