import { lineWinsMaterial } from "./hints";
import { L } from "./hints/core";
import type { ReviewMove } from "./types";

/** A half-move of the line: calculated by the player or expected by the engine. */
export type BlindPly = { uci: string; san: string };

/**
 * Blind calculation: after the right move, its best reply then your next move, as arrows, without moving the pieces.
 * Only when the engine's line goes that far and wins material (like the line Galahad comments on).
 * Problems, endgames and repertoire positions do not ask Galahad's questions.
 */
export function blindExercise(move: ReviewMove, often = false): boolean {
  if (move.puzzle || move.endgame || move.repertoire || !move.pv) return false;
  return blindSampled(move, often) && move.pv.length >= 3 && move.pv[0] === move.bestUci && lineWinsMaterial(move.fenBefore, move.pv);
}

/**
 * Only one position in three: the step lengthens the exercise, it is not asked every time. Two in three when it is your weak point (`often`).
 * Stable choice (same position, same answer).
 */
export const BLIND_ONE_IN = 3;
export function blindSampled(move: Pick<ReviewMove, "fenBefore">, often = false): boolean {
  const slot = [...move.fenBefore].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7) % BLIND_ONE_IN;
  return often ? slot !== 1 : slot === 0;
}

/** Galahad's verdict (English notation: the bubble translates it): the whole line, and where the calculation departs from it (`played` may be incomplete if the player gives up). */
export function blindVerdict(expected: [BlindPly, BlindPly], played: BlindPly[]): { correct: boolean; text: string } {
  const [reply, follow] = expected.map((ply) => ply.san);
  const [myReply, myFollow] = played.map((ply) => ply.san);
  if (played[0]?.uci === expected[0].uci && played[1]?.uci === expected[1].uci) {
    return { correct: true, text: L(`Tu as vu toute la suite : ${reply}, puis ${follow}.`, `You saw the whole line: ${reply}, then ${follow}.`) };
  }
  if (!myReply) return { correct: false, text: L(`La suite : ${reply}, puis ${follow}.`, `The line: ${reply}, then ${follow}.`) };
  if (played[0].uci !== expected[0].uci) {
    return { correct: false, text: L(`Sa meilleure réponse est ${reply} (pas ${myReply}), puis ${follow}.`, `Their best reply is ${reply} (not ${myReply}), then ${follow}.`) };
  }
  return { correct: false, text: myFollow
    ? L(`Sa réponse ${reply}, oui. Ensuite ${follow} (pas ${myFollow}).`, `Their reply ${reply}, yes. Then ${follow} (not ${myFollow}).`)
    : L(`Sa réponse ${reply}, oui. Ensuite ${follow}.`, `Their reply ${reply}, yes. Then ${follow}.`) };
}
