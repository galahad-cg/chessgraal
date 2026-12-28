import { Chess } from "chess.js";
import { ACCEPTABLE_LOSS_CP, type compareCandidate } from "../../lib/exerciseCompare";
import { mateLengthAfterMove } from "../../lib/engineScore";
import { applyUci } from "../../lib/exerciseSequence";
import { solutionExplanation } from "../../lib/hints";
import { L } from "../../lib/hints/core";
import type { PuzzleState } from "../../lib/puzzles";
import { TACTIC_THEMES } from "../../lib/tacticThemes";
import { medalName } from "../../lib/themeRatings";
import type { EngineEval, ReviewMove } from "../../lib/types";
import { acceptableSentence, reasonTail, solutionSentence } from "./exerciseHelpers";

/** Change in the rating after a problem, and the theme's medal when this one earned it, following the message (empty if nothing was recorded). */
export function puzzleRatingDelta(after: PuzzleState | null, before: PuzzleState): string {
  if (!after) return "";
  const theme = after.log[0]?.theme;
  const medal = theme && after.themes[theme]?.medal;
  const won = medal && medal !== before.themes[theme]?.medal ? ` ${L("Nouvelle médaille", "New medal")} · ${TACTIC_THEMES.find(({ id }) => id === theme)?.label}${L(" : ", ": ")}${medalName(medal).toLowerCase()}.` : "";
  return ` ${L("Classement", "Rating")} ${after.rating} (${after.rating >= before.rating ? "+" : "−"}${Math.abs(after.rating - before.rating)}).${won}`;
}

/** The best move was found: it is said as it is, without an interjection (“Bien vu”, “Oui”…) that would only lengthen the bubble. */
const bestMoveLine = (san: string) => L(`${san} est le meilleur coup.`, `${san} is the best move.`);

/** Move accepted: the move played is named, then the “why” (the start of the explanation repeats the move already named). */
export function acceptedMoveMessage(san: string, comparison: ReturnType<typeof compareCandidate>, explanation: string, bestSan?: string): string {
  if (comparison.isBest) return `${bestMoveLine(san)}${reasonTail(explanation)}`;
  // The move is only acceptable: the best one, which the player did not find, is named (and marked with an arrow on the board).
  const better = bestSan && bestSan !== san ? L(` Le meilleur coup était ${bestSan} (flèche).`, ` The best move was ${bestSan} (arrow).`) : "";
  const sentence = comparison.keepsForcedMate
    ? `${L(`Coup acceptable : ${san} conserve un mat forcé aussi rapide que la référence.`, `Acceptable move: ${san} keeps a forced mate as fast as the reference.`)}${reasonTail(explanation)}`
    : acceptableSentence(san, explanation, ACCEPTABLE_LOSS_CP / 100);
  return `${sentence}${better}`;
}

/**
 * Mate exercise: only the main line (PV of the initial analysis) is expected. Another move is accepted
 * only if it keeps an equally fast mate; otherwise we warn that it is not the right path, without calling it bad.
 */
export function mateLineStatus({ move, stepIndex, stepExpectedUci, playedUci, candidate }: {
  move: ReviewMove;
  stepIndex: number;
  stepExpectedUci: string | null;
  playedUci: string;
  candidate: EngineEval;
}): { mateTarget: number | null; candidateMateLength: number | null; offMateLine: boolean } {
  const mateTarget = move.evalBeforeMate && move.evalBeforeMate > 0 ? move.evalBeforeMate - stepIndex : null;
  const candidateMateLength = mateLengthAfterMove(candidate);
  const offMateLine =
    mateTarget !== null &&
    mateTarget > 1 &&
    Boolean(stepExpectedUci) &&
    playedUci !== stepExpectedUci &&
    !(candidateMateLength !== null && candidateMateLength <= mateTarget);
  return { mateTarget, candidateMateLength, offMateLine };
}

/** “Solution” message: the expected best move and its explanation. */
export function solutionAnnouncement(move: ReviewMove, currentStepFen: string, stepExpectedUci: string | null): string {
  const solutionUci = stepExpectedUci ?? move.bestUci ?? move.pv?.[0];
  let solutionSan = move.bestSan;
  if (solutionUci && currentStepFen) {
    try {
      const probe = new Chess(currentStepFen);
      const played = applyUci(probe, solutionUci);
      if (played) solutionSan = played.san;
    } catch {
      // fallback
    }
  }
  return solutionSan
    ? `${L("Solution : ", "Solution: ")}${solutionSentence((solutionUci && currentStepFen && solutionExplanation(currentStepFen, solutionUci, move.pv, false, currentStepFen === move.fenBefore ? move.exchangeSquare ?? null : null)) || `${solutionSan}.`)}`
    : L("Le meilleur coup n’est pas disponible dans l’analyse enregistrée.", "The best move is not available in the saved analysis.");

}
