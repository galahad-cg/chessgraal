import type { EngineEval } from "./types";

type Score = Pick<EngineEval, "scoreCp" | "mate">;

/**
 * Converts a UCI mate score into a comparable numeric value.
 * UCI convention: mate > 0 = the side to move mates; mate < 0 = the side to move is mated;
 * mate 0 = the side to move IS ALREADY mated (checkmate position). Stockfish 19 emits
 * `score mate 0` on such a position: it is neither equality nor stalemate.
 */
export function mateToComparableScore(mate: number): number {
  if (mate === 0) return -100000;
  const distance = Math.min(99, Math.abs(mate));
  return Math.sign(mate) * (100000 - distance * 100);
}

/**
 * Score of the position after a move (given from the point of view of the opponent, on the move) expressed as a line
 * of the previous position: point of view of the one who played, mate distance counted from this move.
 * After the move, mate -k (the opponent is mated in k) becomes a mate in k + 1; mate +k remains a mate suffered in k.
 */
export function asLineFromBefore(after: Score): Score {
  if (after.mate === null) return { scoreCp: -after.scoreCp, mate: null };
  const mate = after.mate <= 0 ? 1 - after.mate : -after.mate;
  return { scoreCp: mateToComparableScore(mate), mate };
}

/** Distance of the mate given by the move leading to `after` (the move itself counted), or null if it does not mate. */
export function mateLengthAfterMove(after: Score): number | null {
  const { mate } = asLineFromBefore(after);
  return mate !== null && mate > 0 ? mate : null;
}

/** Inverse of `asLineFromBefore`: score, after its first move, of a line of the starting position. */
export function afterFirstMove(line: Score): Score {
  if (line.mate === null) return { scoreCp: -line.scoreCp, mate: null };
  const mate = line.mate > 0 ? 1 - line.mate : -line.mate;
  return { scoreCp: mateToComparableScore(mate), mate };
}
