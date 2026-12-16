import { useMemo, useState } from "react";
import type { OpponentChoice } from "../../lib/hints";
import { L } from "../../lib/hints/core";
import { recordThreatAnswer } from "../../lib/threatReading";
import type { HintLevel } from "../../lib/adaptive";
import type { MoveClass, ReviewMove } from "../../lib/types";
import { whyQuestion } from "../../lib/whyQuestion";

/**
 * “Quel est le thème tactique ?”: the best move found alone (without the hint that names the theme, without the solution),
 * Galahad asks for the motif before showing his message; the motif and the idea to remember follow the answer.
 */
export function useWhyQuiz({ move, replayed = false, announced, signalled, finished, exploring, showSolution, hintLevel, verdict, message }: {
  move: ReviewMove;
  /** Exercise played again: the theme has just been given, it is not asked twice. */
  replayed?: boolean;
  /** Theme announced at the top of the exercise: already known, it is not asked. */
  announced?: string;
  /** Theme the answered signal question gave: naming it again would repeat it. */
  signalled?: string | null;
  finished: boolean;
  exploring: boolean;
  showSolution: boolean;
  hintLevel: HintLevel;
  verdict: MoveClass | null;
  message: string;
}) {
  const question = useMemo(() => (move.puzzle || move.endgame || move.repertoire ? null : whyQuestion(move, announced, signalled)), [move, announced, signalled]);
  const [answer, setAnswer] = useState<{ choice: OpponentChoice; message: string } | null>(null);
  // The wrong answers already given (offered no more after “Réessayer”); only the first answer counts in the statistics.
  const [refused, setRefused] = useState<string[]>([]);
  const [counted, setCounted] = useState(false);
  // Forgotten during the render, not in an effect: a deferred effect could wipe an answer given as soon as the question appeared.
  const [askedFor, setAskedFor] = useState({ move, finished });
  if (askedFor.move !== move || askedFor.finished !== finished) {
    setAskedFor({ move, finished });
    setAnswer(null);
    setRefused([]);
    setCounted(false);
  }
  // Hint 2 names the theme: the question would teach nothing more.
  const earned = finished && !replayed && !exploring && !showSolution && hintLevel < 2 && (verdict === "best" || !verdict);
  const quiz = earned ? question : null;
  const answered = answer && answer.message === message ? answer.choice : null;
  return {
    quiz,
    asking: quiz !== null && answer === null,
    answerQuiz: (choice: OpponentChoice) => {
      if (!counted) { recordThreatAnswer("why", choice.correct); setCounted(true); }
      if (!choice.correct) setRefused((list) => [...list, choice.text]);
      setAnswer({ choice, message });
    },
    refused,
    /** A wrong answer was given: “Réessayer” asks the question again without it. */
    retry: quiz !== null && answered && !answered.correct ? () => setAnswer(null) : null,
    // Theme names are quoted: they differ in gender and keep their capital inside the sentence.
    prefix: answered && !answered.correct ? L(`Non, pas “${answered.text}”.`, `No, not “${answered.text}”.`) : null,
    question: refused.length > 0 ? L(`Non, pas “${refused[refused.length - 1]}”. Quel est le thème tactique ?`, `No, not “${refused[refused.length - 1]}”. Which tactical theme is it?`) : L("C’est le bon coup. Quel est le thème tactique ?", "That’s the right move. Which tactical theme is it?"),
  };
}
