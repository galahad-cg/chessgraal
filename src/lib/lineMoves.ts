import { Chess } from "chess.js";
import { fenPositionKey } from "./openings";

export type LineMove = { san: string; uci: string; number: string | null; fen: string; before: string };

// The move between two positions never changes, and finding it is costly: without this memory, a long line is replayed
// in full at each step, which freezes then crashes the screen while ‹ is held.
const found = new Map<string, { san: string; uci: string } | null>();
const MAX_FOUND = 2000;

function moveBetween(before: string, after: string): { san: string; uci: string } | null {
  const key = `${before}|${after}`;
  const known = found.get(key);
  if (known !== undefined) return known;
  const target = fenPositionKey(after);
  const move = new Chess(before).moves({ verbose: true }).find((candidate) => fenPositionKey(candidate.after) === target);
  const link = move ? { san: move.san, uci: move.from + move.to + (move.promotion ?? "") } : null;
  if (found.size >= MAX_FOUND) found.clear();
  found.set(key, link);
  return link;
}

/** Moves that link two successive positions; an impossible jump (edited position) cuts the list. */
export function lineMoves(fens: string[]): LineMove[] {
  const moves: LineMove[] = [];
  for (let i = 1; i < fens.length; i += 1) {
    try {
      const move = moveBetween(fens[i - 1], fens[i]);
      if (!move) break;
      const [, turn, , , , fullMove] = fens[i - 1].split(" ");
      const white = turn === "w";
      const full = Number(fullMove) || 1;
      moves.push({ ...move, number: white ? `${full}.` : i === 1 ? `${full}…` : null, fen: fens[i], before: fens[i - 1] });
    } catch {
      break;
    }
  }
  return moves;
}
