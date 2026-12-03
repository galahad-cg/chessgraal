import { average, round1 } from "./numbers";
import type { EngineEval, ReviewMove } from "./types";

/** Only the score values count for the accuracy calculations. */
export type ScoreLike = Pick<EngineEval, "scoreCp" | "mate">;

/** Converts an engine score into an expected score (0..1), indicative logistic model. */
export function expectedScore(scoreCp: number, mate: number | null | undefined): number {
  // UCI: mate > 0 = the side to move mates; mate <= 0 = the side to move is mated (mate 0 = checkmate already on the board).
  if (mate !== null && mate !== undefined) return mate > 0 ? 1 : 0;
  const bounded = Math.max(-2000, Math.min(2000, scoreCp));
  return 1 / (1 + Math.exp(-bounded / 400));
}

/** Expected-score loss in percentage points, less dependent on the material context. */
export function expectedScoreLoss(before: ScoreLike, after: ScoreLike): number {
  const beforeExpected = expectedScore(before.scoreCp, before.mate);
  // Stockfish gives the score after the move from the opponent's point of view (the new side to move).
  // The expected score of the one who just played is its complement. We do not negate `mate`:
  // -0 === 0, which would confuse « opponent mated » (mate 0) with equality.
  const afterExpected = 1 - expectedScore(after.scoreCp, after.mate);
  return Math.max(0, (beforeExpected - afterExpected) * 100);
}

/** Floor rating of a move in the harmonic mean: a single total blunder must not crush the whole game. */
const MOVE_ACCURACY_FLOOR = 5;

/** Weight of the harmonic mean against the simple mean. */
const HARMONIC_WEIGHT = 0.25;

/** Rating of a move (0..100), which drops quickly with the loss. */
function moveAccuracy(loss: number): number {
  return Math.max(0, Math.min(100, 110 * Math.exp(-0.1 * loss) - 10));
}

/**
 * Chessgraal metric: each move gets its rating, then the simple mean and the harmonic mean are blended, the latter giving
 * their weight to the bad moves that the good ones would otherwise dilute. Constants calibrated on a sample of 38 games:
 * mean gap of 3.7 points, 4 to 5 on games kept out of the calibration.
 */
export function accuracyFromExpectedLosses(losses: number[]): number {
  if (losses.length === 0) return 100;
  const scores = losses.map(moveAccuracy);
  const mean = average(scores);
  const harmonic = scores.length / scores.reduce((sum, score) => sum + 1 / Math.max(score, MOVE_ACCURACY_FLOOR), 0);
  return round1(mean * (1 - HARMONIC_WEIGHT) + harmonic * HARMONIC_WEIGHT);
}

/**
 * Expected-score loss (percentage points) of an already analysed move, recomputed from the fields recorded
 * in `ReviewMove`: allows aggregating accuracy by phase without rerunning the engine.
 */
export function moveExpectedLoss(move: ReviewMove): number {
  const before: ScoreLike = { scoreCp: move.evalBefore, mate: move.evalBeforeMate ?? null };
  // `evalAfterForMover` is the score after the move brought back to the player who made it; the engine gave it from the opponent's point of view.
  const after: ScoreLike = { scoreCp: -move.evalAfterForMover, mate: move.evalAfterMate ?? null };
  return expectedScoreLoss(before, after);
}

/** Accuracy of a side from its analysed moves; null if it played none. */
export function sideAccuracy(moves: ReviewMove[], color: ReviewMove["color"]): number | null {
  const own = moves.filter((move) => move.color === color);
  return own.length ? accuracyFromExpectedLosses(own.map(moveExpectedLoss)) : null;
}
