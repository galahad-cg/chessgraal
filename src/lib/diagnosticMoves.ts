/** Tools on the player's analysed moves: mistakes, motifs, expected score and per-game metrics. */
import type { ReviewMove, TacticalMotifType } from "./types";
import { accuracyFromExpectedLosses, expectedScore, moveExpectedLoss } from "./accuracy";
import type { PlayerGameSample } from "./diagnosticTypes";

/* ------------------------------------------------------------------ tools on the moves */

const ERROR_CLASSES = new Set<ReviewMove["classification"]>(["inaccuracy", "mistake", "blunder"]);

export function isError(move: ReviewMove): boolean {
  return ERROR_CLASSES.has(move.classification);
}

export function hasMotif(move: ReviewMove, type: TacticalMotifType): boolean {
  return (move.tacticalMotifs ?? []).some((motif) => motif.type === type);
}

/** Expected score (0..1) of the player about to move, before their move. */
export function moverExpectedBefore(move: ReviewMove): number {
  return expectedScore(move.evalBefore, move.evalBeforeMate ?? null);
}

/** Expected score (0..1) of the player who has just moved, after their move (complement of the opponent's score). */
export function moverExpectedAfter(move: ReviewMove): number {
  return 1 - expectedScore(-move.evalAfterForMover, move.evalAfterMate ?? null);
}

/* ------------------------------------------------------------------ per-game metrics */

export type GameMetrics = { blunders: number; mistakes: number; inaccuracies: number; severe: number; accuracy: number };

export function gameMetrics(sample: PlayerGameSample): GameMetrics {
  const count = (cls: ReviewMove["classification"]) => sample.moves.filter(({ move }) => move.classification === cls).length;
  const blunders = count("blunder");
  const mistakes = count("mistake");
  return {
    blunders,
    mistakes,
    inaccuracies: count("inaccuracy"),
    severe: blunders + mistakes,
    accuracy: accuracyFromExpectedLosses(sample.moves.map(({ move }) => moveExpectedLoss(move))),
  };
}
