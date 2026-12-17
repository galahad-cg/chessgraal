import { useMemo, useState } from "react";
import { refutationQuestion, type OpponentChoice } from "../../lib/hints";
import { L } from "../../lib/hints/core";
import { recordThreatAnswer } from "../../lib/threatReading";
import type { WrongAttempt } from "./exerciseTypes";

/**
 * “Trouve la réfutation”: after a refused move that loses material or gets mated, Galahad first asks
 * what the opponent replies (A, B, C or “?”); arrow, marked squares and explanation arrive only after the answer.
 * `fen` is the position after the refused move, opponent to move.
 */
export function useRefutationQuiz({ wrong, fen, message, enabled = true }: { wrong: WrongAttempt | null; fen: string; message: string; enabled?: boolean }) {
  const quiz = useMemo(
    () => enabled && wrong && !wrong.offLine && wrong.refutationUci && (wrong.lostMaterial || wrong.mateAgainst) ? refutationQuestion(fen, wrong.refutationUci, Boolean(wrong.mateAgainst)) : null,
    // The question is frozen at the moment of the refusal: only a new attempt renews it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wrong],
  );
  // An answer belongs to its refusal: not forgotten in an effect, which could wipe one given as soon as the question appeared.
  const [given, setGiven] = useState<{ choice: OpponentChoice; message: string; wrong: WrongAttempt | null } | null>(null);
  const answer = given && given.wrong === wrong ? given : null;
  const asking = quiz !== null && answer === null;
  // The answer's verdict and the rule apply only to the refusal message (not to the steps of the line opened afterwards).
  const answered = answer && answer.message === message ? answer.choice : null;
  return {
    quiz,
    asking,
    answerQuiz: (choice: OpponentChoice) => { recordThreatAnswer("refutation", choice.correct); setGiven({ choice, message, wrong }); },
    quizPrefix: !answered || answered.correct ? null
      : answered.uci ? L(`Non, pas ${answered.text}.`, `No, not ${answered.text}.`) : L("Non, c’est l’un des trois autres.", "No, it is one of the other three."),
    quizRule: answered ? quiz?.rule ?? null : null,
    quizQuestion: L("Ce coup a une faille. Que répond l’adversaire ?", "This move has a flaw. How does your opponent reply?"),
  };
}
