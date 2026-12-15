import { exerciseQuestion } from "./hints";
import { signalQuestion, signalTheme } from "./tacticSignals";
import type { TacticThemeId } from "./tacticThemes";
import type { AnswerKind } from "./threatReading";
import type { ReviewMove } from "./types";
import { whyQuestion } from "./whyQuestion";
import { candidateExercise } from "./candidateMoves";

/** Reading a board costs a move generation: each answer is kept per position, a session start asks the same ones again. */
function remembered<V>(read: (move: ReviewMove) => V): (move: ReviewMove) => V {
  const known = new WeakMap<ReviewMove, V>();
  return (move) => {
    if (known.has(move)) return known.get(move) as V;
    const value = read(move);
    known.set(move, value);
    return value;
  };
}

/** The signal question comes only in own-game exercises, when nothing threatens the player. */
const maySignal = remembered((move: ReviewMove): boolean => {
  if (move.puzzle || move.endgame || move.repertoire) return false;
  const threat = exerciseQuestion(move.fenBefore);
  return !threat || threat.kind === "calm";
});

const signalOf = remembered(signalTheme);

/** Does this position ask the player to find one of these signals? */
export function showsSignal(move: ReviewMove, signals: Set<TacticThemeId>): boolean {
  const theme = signalOf(move);
  return theme !== null && signals.has(theme) && maySignal(move);
}

/**
 * Does this position exercise the question where the player goes wrong most? The sessions then offer more of them.
 * Problems, endgames and repertoire positions do not ask these questions.
 */
export function trainsAnswerKind(move: ReviewMove, kind: AnswerKind): boolean {
  let byKind = kinds.get(move);
  if (!byKind) kinds.set(move, (byKind = new Map()));
  let answer = byKind.get(kind);
  if (answer === undefined) byKind.set(kind, (answer = readsAnswerKind(move, kind)));
  return answer;
}

const kinds = new WeakMap<ReviewMove, Map<AnswerKind, boolean>>();

function readsAnswerKind(move: ReviewMove, kind: AnswerKind): boolean {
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
      return whyQuestion(move) !== null && whyQuestion(move, maySignal(move) ? signalOf(move) : null) !== null;
    // Not asked when the signal question comes instead.
    case "candidates":
      return candidateExercise(move) !== null && !(maySignal(move) && signalOf(move) !== null);
    case "visualize":
      // The “follow-up as arrows” step no longer exists.
      return false;
  }
}
