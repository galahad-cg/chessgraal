import { exerciseQuestion } from "./hints";
import { signalQuestion } from "./tacticSignals";
import type { AnswerKind } from "./threatReading";
import type { ReviewMove } from "./types";
import { whyQuestion } from "./whyQuestion";
import { candidateExercise } from "./candidateMoves";

/**
 * Does this position exercise the question where the player goes wrong most? The sessions then offer more of them.
 * Problems, endgames and repertoire positions do not ask these questions.
 */
export function trainsAnswerKind(move: ReviewMove, kind: AnswerKind): boolean {
  if (move.puzzle || move.endgame || move.repertoire) return false;
  switch (kind) {
    case "mate":
    case "capture":
    case "calm":
      return exerciseQuestion(move.fenBefore)?.kind === kind;
    // “Do you see a tactical signal?” (stored as “weakness”) is asked only if nothing is threatening.
    case "weakness": {
      const threat = exerciseQuestion(move.fenBefore);
      return (!threat || threat.kind === "calm") && signalQuestion(move, () => 0) !== null;
    }
    // The game's move had a refutation: it is the move one risks playing again.
    case "refutation":
      return Boolean(move.refutationUci);
    case "why":
      return whyQuestion(move) !== null;
    // The solution line contains at least one opponent reply to guess.
    case "predict":
      return (move.pv?.length ?? 0) >= 2;
    case "candidates":
      return candidateExercise(move) !== null;
    case "visualize":
      // The “follow-up as arrows” step no longer exists.
      return false;
  }
}
