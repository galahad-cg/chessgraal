import { moveExpectedLoss } from "./accuracy";
import { bandsLost, scoreSentence } from "./hints";
import { L } from "./hints/core";
import { frenchSan } from "./reviewFormat";
import type { ReviewMove } from "./types";

/** Steps of the verbal scale (equal → worse…) that a move must lose to be the game's turning point. */
const TURNING_MIN_BANDS = 2;

/** Score brought back to the point of view of the side playing; an announced mate is worth an extreme score, never centipawns. */
const MATE_CP = 10000;

type MoverScores = { bestCp: number; playedCp: number };

function moverScores(move: ReviewMove): MoverScores {
  const bestCp = move.evalBeforeMate != null ? (move.evalBeforeMate > 0 ? MATE_CP : -MATE_CP) : move.evalBefore;
  // After the move, the engine speaks for the opponent: its mate (> 0) is a loss for the side that has just played.
  const playedCp = move.evalAfterMate != null ? (move.evalAfterMate > 0 ? -MATE_CP : MATE_CP) : move.evalAfterForMover;
  return { bestCp, playedCp };
}

/**
 * The followed player's move where the game turned: the mistake or blunder that costs the most and makes the position lose at least two steps.
 * A game without a mistake of this size has no turning point: nothing is said.
 */
export function turningPoint(moves: ReviewMove[], color: ReviewMove["color"]): ReviewMove | null {
  let found: ReviewMove | null = null;
  let foundLoss = 0;
  for (const move of moves) {
    if (move.color !== color || (move.classification !== "mistake" && move.classification !== "blunder")) continue;
    if (bandsLost(moverScores(move)) < TURNING_MIN_BANDS) continue;
    const loss = moveExpectedLoss(move);
    if (loss > foundLoss) { found = move; foundLoss = loss; }
  }
  return found;
}

const notation = (move: ReviewMove) => `${move.moveNumber}${move.color === "b" ? "…" : "."} ${frenchSan(move.san)}`;

/** Galahad's sentence about the game's turning point: the move played, the one that avoided it, and what the position became (in words). */
export function turningPointText(moves: ReviewMove[], color: ReviewMove["color"]): string | null {
  const move = turningPoint(moves, color);
  if (!move) return null;
  const best = move.bestSan && move.bestUci !== move.uci ? `${move.moveNumber}${move.color === "b" ? "…" : "."} ${frenchSan(move.bestSan)}` : null;
  const lead = best
    ? L(`Le tournant de ta partie : ${notation(move)}, au lieu de ${best}.`, `The turning point of your game: ${notation(move)}, instead of ${best}.`)
    : L(`Le tournant de ta partie : ${notation(move)}.`, `The turning point of your game: ${notation(move)}.`);
  return `${lead} ${scoreSentence(moverScores(move))}`;
}
