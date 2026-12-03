import { Chess } from "chess.js";
import { evaluateMoveClassification } from "../../lib/exploration";
import type { compareCandidate } from "../../lib/exerciseCompare";
import {
  captureBalance, capturedValue, explainRejectedMove, ignoredThreatLine, lineLosesMaterial, lineWalkthrough, materialComparison,
  missedThemeText, replyExplanation, replyThreatMarks, type OpponentQuestion,
} from "../../lib/hints";
import type { EngineEval, MoveClass, ReviewMove } from "../../lib/types";
import type { WrongAttempt } from "./exerciseTypes";
import { L } from "../../lib/hints/core";
import { ENGINE_SCORE_LINE, registerMistake, tipFits, uciForMove, type ExerciseContext } from "./exerciseHelpers";

/** Move refused: what Galahad says, the displayed verdict, the theme's tip and the wrong move left on the board until « Réessayer ». */
export function rejectedMoveFeedback({ move, theme, played, currentStepFen, candidateFen, reference, candidate, comparison, inMateSequence, stepExpectedUci, stepIndex, question, questionAnswered, revealUnused, offMateLine, mateTarget, candidateMateLength }: {
  move: ReviewMove;
  theme: ExerciseContext["theme"];
  played: ReturnType<Chess["move"]>;
  currentStepFen: string;
  candidateFen: string;
  reference: EngineEval;
  candidate: EngineEval;
  comparison: ReturnType<typeof compareCandidate>;
  inMateSequence: boolean;
  stepExpectedUci: string | null;
  stepIndex: number;
  question: OpponentQuestion | null;
  questionAnswered: boolean;
  /** No wrong answer to « Que veut l'adversaire ? » has been given (the right answer need not be recalled). */
  revealUnused: boolean;
  offMateLine: boolean;
  mateTarget: number | null;
  candidateMateLength: number | null;
}): { message: string; verdict: MoveClass; lessonTip: string | null; wrong: WrongAttempt } {
  const material = comparison.mateInvolved || inMateSequence ? null : materialComparison(currentStepFen, uciForMove(played), candidate.pv, reference.pv ?? [], reference.scoreCp - comparison.candidateForMover);
  const replyText = comparison.acceptable || !candidate.pv[0] ? null : replyExplanation(candidateFen, candidate.pv[0], candidate.pv, comparison.mateInvolved ? undefined : { playedCp: comparison.candidateForMover, bestCp: reference.scoreCp }, played.captured, { playedTo: played.to, material, before: { fen: currentStepFen, uci: uciForMove(played), bestUci: reference.pv?.[0] } })?.replace(/^Réponse : /, "Il répond ") ?? null;

  // A forced mate is announced: the opposing reply is enough, the detail (unprotected piece, fork) would drown the essential.
  const mateAnnounced = !inMateSequence && candidate.mate !== null && candidate.mate > 0;
  // « La dame tombe. Personne ne la gardait. » already says it was en prise.
  const tactical = inMateSequence || comparison.mateInvolved || / (tombe|falls)\. /.test(replyText ?? "")
    ? null
    : explainRejectedMove({ fenBefore: currentStepFen, fenAfter: candidateFen, color: move.color, replyUci: candidate.pv[0] });
  const missedTheme = comparison.mateInvolved || inMateSequence ? null : missedThemeText(currentStepFen, stepExpectedUci ?? move.bestUci ?? reference.pv?.[0] ?? "", reference.pv);
  // The last line (engine score) stays last: extra lines are inserted before it.
  const withExtras = (text: string | null, extras: (string | null)[]) => {
    const added = extras.filter(Boolean).join("\n");
    if (!added) return text;
    if (!text) return added;
    const score = ENGINE_SCORE_LINE.exec(text);
    return score ? `${text.slice(0, score.index)}\n${added}\n${score[1]}` : `${text}\n${added}`;
  };
  // Reply, reason and score are already there: the theme would lengthen the bubble without explaining anything about that move.
  const crowded = (replyText?.split("\n").length ?? 0) >= 3;
  const reminder = question && questionAnswered && stepIndex === 0 && candidate.pv[0] ? ignoredThreatLine(question, revealUnused, currentStepFen, candidateFen, candidate.pv[0]) : null;
  const message = offMateLine
    ? L(
      `${played.san} sort de la ligne de mat en ${mateTarget}. Ce n’est pas forcément un mauvais coup, mais ${
        candidateMateLength !== null
          ? `le mat ne viendrait qu’en ${candidateMateLength} coups`
          : "je ne vois plus de mat forcé aussi rapide"
      }. Réessaie pour rester sur la voie la plus courte.`,
      `${played.san} leaves the mating line in ${mateTarget}. It is not necessarily a bad move, but ${
        candidateMateLength !== null
          ? `the mate would only come in ${candidateMateLength} moves`
          : "I no longer see a forced mate that fast"
      }. Try again to stay on the shortest route.`,
    )
    : [inMateSequence ? L(`${played.san} concède la séquence de mat.`, `${played.san} gives up the mating sequence.`) : candidate.mate !== null && candidate.mate > 0 ? L(`${played.san} te fait mater en ${candidate.mate} coup${candidate.mate > 1 ? "s" : ""}.`, `${played.san} lets you get mated in ${candidate.mate} move${candidate.mate > 1 ? "s" : ""}.`) : null, tactical, withExtras(mateAnnounced ? replyText?.split(" — ")[0] ?? null : replyText, [reminder, material?.text ?? null, crowded ? null : missedTheme])].filter(Boolean).join("\n") || L(`${played.san} n’est pas le bon coup.`, `${played.san} is not the right move.`);


  // The position played stays displayed with its verdict and the best opposing reply, until « Réessayer ».
  // The move is refused: the badge cannot be positive, even if the expected score stays close (e.g. winning position, missed mate).
  const rawVerdict = evaluateMoveClassification(reference, candidate, uciForMove(played), currentStepFen).classification;
  const verdict: MoveClass = !offMateLine && (rawVerdict === "mistake" || rawVerdict === "blunder") ? rawVerdict : "inaccuracy";
  const lostLine = !offMateLine && !inMateSequence && !comparison.mateInvolved && candidate.pv[0] && lineLosesMaterial(candidateFen, candidate.pv, played.captured);
  // The theme's tip appears only if this attempt illustrates it: a simple exchange is not a piece en prise.
  const tipFitsAttempt = theme && tipFits(theme.id, { lostMaterial: Boolean(lostLine), mateAgainst: (candidate.mate ?? 0) > 0, mateAvailable: (reference.mate ?? 0) > 0, advantageCp: reference.scoreCp });
  const lessonTip = theme && tipFitsAttempt ? registerMistake(theme) : null;
  // Forced mate against the player: the line up to the mate shows it (beyond a mate in 1, which the arrow already shows).
  const mateSteps = !offMateLine && !inMateSequence && candidate.mate !== null && candidate.mate > 1
    ? lineWalkthrough(candidateFen, candidate.pv.slice(0, 2 * candidate.mate - 1), null, { opponentFirst: true, explained: Boolean(replyText) })
    : null;
  const mateLine = mateSteps?.length && new Chess(mateSteps[mateSteps.length - 1].fen).isCheckmate() ? mateSteps : null;
  const wrong: WrongAttempt = {
    refutationUci: candidate.pv[0] ?? null,
    refutation: lostLine
      ? { fen: candidateFen, steps: lineWalkthrough(candidateFen, candidate.pv, comparison.candidateForMover, { opponentFirst: true, startBalance: capturedValue(played.captured), bestCp: comparison.mateInvolved ? null : reference.scoreCp, explained: Boolean(replyText) }) ?? [] }
      : mateLine ? { fen: candidateFen, steps: mateLine, mate: true } : undefined,
    offLine: offMateLine,
    lostMaterial: Boolean(lostLine),
    mateAgainst: (candidate.mate ?? 0) > 0,
    marks: offMateLine || !candidate.pv[0] ? [] : replyThreatMarks(candidateFen, candidate.pv[0]),
    balance: offMateLine || !candidate.pv[0] ? null : captureBalance(candidateFen, candidate.pv[0]),
  };
  return { message, verdict, lessonTip, wrong };
}
