import { Chess } from "chess.js";
import type { ReviewMove } from "./types";

export type ForcingMove = { uci: string; san: string };

/** Your forced moves: the side to move's checks and captures (promotions count once per square). */
export function forcingMoves(fen: string): ForcingMove[] {
  try {
    const seen = new Set<string>();
    return new Chess(fen).moves({ verbose: true }).flatMap((move) => {
      const uci = `${move.from}${move.to}`;
      if (seen.has(uci) || !(move.captured || move.san.includes("+") || move.san.includes("#"))) return [];
      seen.add(uci);
      return [{ uci, san: move.san }];
    });
  } catch {
    return [];
  }
}

const MIN_CANDIDATES = 2;
const MAX_CANDIDATES = 6;

/**
 * « Before playing, show your checks and captures »: only when the solution is one, there are enough to search
 * and not too many to show them all. Without promotion (its piece choice has no place here).
 * Problems, endgames and repertoire positions do not ask Galahad's questions; nor does a position where the side to move is in check.
 */
export function candidateExercise(move: ReviewMove): ForcingMove[] | null {
  if (move.puzzle || move.endgame || move.repertoire || !move.bestUci) return null;
  // In check, the question is how to parry it, not which checks and captures exist.
  try { if (new Chess(move.fenBefore).isCheck()) return null; } catch { return null; }
  const forcing = forcingMoves(move.fenBefore);
  if (forcing.length < MIN_CANDIDATES || forcing.length > MAX_CANDIDATES) return null;
  if (!forcing.some((candidate) => candidate.uci === move.bestUci!.slice(0, 4))) return null;
  if (forcing.some((candidate) => /=/.test(candidate.san))) return null;
  return forcing;
}
