import { exerciseQuestion } from "./hints";
import { signalQuestion, signalTheme } from "./tacticSignals";
import type { TacticThemeId } from "./tacticThemes";
import type { AnswerKind } from "./threatReading";
import type { ReviewMove } from "./types";
import { whyQuestion } from "./whyQuestion";
import { candidateExercise } from "./candidateMoves";

/** The signal question comes only in own-game exercises, when nothing threatens the player. */
function maySignal(move: ReviewMove): boolean {
  if (move.puzzle || move.endgame || move.repertoire) return false;
  const threat = exerciseQuestion(move.fenBefore);
  return !threat || threat.kind === "calm";
}

/** Does this position ask the player to find one of these signals? */
export function showsSignal(move: ReviewMove, signals: Set<TacticThemeId>): boolean {
  const theme = signalTheme(move);
  return theme !== null && signals.has(theme) && maySignal(move);
}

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
    // “Do you see a tactical signal?” (stored as “weakness”).
    case "weakness":
      return maySignal(move) && signalQuestion(move, () => 0) !== null;
    // The game's move had a refutation: it is the move one risks playing again.
    case "refutation":
      return Boolean(move.refutationUci);
    // Not asked when the signal question has already given the theme.
    case "why":
      return whyQuestion(move) !== null && whyQuestion(move, maySignal(move) ? signalTheme(move) : null) !== null;
    // The solution line contains at least one opponent reply to guess.
    case "predict":
      return (move.pv?.length ?? 0) >= 2;
    // Not asked when the signal question comes instead.
    case "candidates":
      return candidateExercise(move) !== null && !(maySignal(move) && signalTheme(move) !== null);
    case "visualize":
      // The “follow-up as arrows” step no longer exists.
      return false;
  }
}
