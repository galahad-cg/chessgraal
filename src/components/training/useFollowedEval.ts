import { useRef } from "react";
import { useReferenceEval } from "../PositionCoach";
import { whitePovScore } from "../../lib/reviewFormat";

/**
 * Score shown by the exercise's eval bar (white's point of view). Once the answer is known it is the score of the move played,
 * except while a variation is browsed: the bar then follows the displayed position (Stockfish, shared cache), keeping its last value while the next one is computed.
 */
export function useFollowedEval({ revealed, browsing, mated, fen, attemptScore }: {
  revealed: boolean;
  /** A line of the solution or refutation is on the board. */
  browsing: boolean;
  /** The displayed position is checkmate (no engine call). */
  mated: boolean;
  fen: string;
  attemptScore: number | null;
}): number | undefined {
  const follows = revealed && browsing;
  const mate = follows && mated;
  const evaluation = useReferenceEval(follows && !mate ? fen : null, 12);
  const fresh = mate ? whitePovScore(-100000, fen) : evaluation ? whitePovScore(evaluation.scoreCp, fen) : undefined;
  const last = useRef<number | undefined>(undefined);
  if (!follows) last.current = undefined;
  else if (fresh !== undefined) last.current = fresh;
  return follows ? (fresh ?? last.current ?? attemptScore ?? undefined) : attemptScore ?? undefined;
}
