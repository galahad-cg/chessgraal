import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { Chess } from "chess.js";
import type { CapturedPieceType } from "../../lib/captured";
import { compareCandidate } from "../../lib/exerciseCompare";
import { acquireEngine, type EngineLease } from "../../lib/enginePool";
import { getNextOpponentMove, getRemainingMateMoves, isForcedMateSequence } from "../../lib/exerciseSequence";
import { solutionExplanation, type OpponentQuestion } from "../../lib/hints";
import { loadPuzzleState, type PuzzleState } from "../../lib/puzzles";
import { round1 } from "../../lib/numbers";
import { uciToSan } from "../../lib/pgn";
import { whitePovScore } from "../../lib/reviewFormat";
import { ASSISTED_HINT_LEVEL, type AttemptOutcome, type HintLevel } from "../../lib/adaptive";
import type { EngineEval, MoveClass, ReviewMove } from "../../lib/types";
import { uciForMove, type ExerciseContext } from "./exerciseHelpers";
import { L } from "../../lib/hints/core";
import { EXERCISE_DEPTH, opponentTurn } from "./exerciseConstants";
import { acceptedMoveMessage, mateLineStatus, puzzleRatingDelta } from "./exerciseMessages";
import { rejectedMoveFeedback } from "./rejectedMoveFeedback";
import type { Tentative, WrongAttempt } from "./exerciseTypes";
import type { useExploreMode } from "./useExploreMode";
import type { useOpponentReply } from "./useOpponentReply";

/** Submission of a player's move: bank problem, mate sequence, engine comparison, success or refused move. */
export function useExerciseSubmit({
  move, context, replayed, locked, showSolution, lineIndex, exploring, explorePlay, currentStepFen, stepIndex, stepExpectedUci, inMateSequence,
  hintLevel, question, questionAnswered, revealUnused, tentative, attemptStartedRef, attemptRecordedRef, opponentReplyTimeoutRef,
  recordPractice, recordAdaptive, onAttemptRecorded, scheduleOpponentReply, playSound,
  setShowSolution, setFen, setBoardKey, setTentative, setChecking, setMessage, setVerdict, setAttemptScore, setFinished, setWrong, setPlayedPv, setLessonTip,
}: {
  move: ReviewMove;
  context: ExerciseContext | undefined;
  /** A finished exercise being played again: nothing more is counted. */
  replayed: boolean;
  locked: boolean;
  showSolution: boolean;
  lineIndex: number | null;
  exploring: boolean;
  explorePlay: ReturnType<typeof useExploreMode>["play"];
  currentStepFen: string;
  stepIndex: number;
  stepExpectedUci: string | null;
  inMateSequence: boolean;
  hintLevel: HintLevel;
  question: OpponentQuestion | null;
  questionAnswered: boolean;
  /** The player has not yet asked for the answer to “Que veut l'adversaire ?”. */
  revealUnused: boolean;
  tentative: Tentative | null;
  attemptStartedRef: MutableRefObject<number>;
  attemptRecordedRef: MutableRefObject<boolean>;
  opponentReplyTimeoutRef: MutableRefObject<number | null>;
  recordPractice: (ok: boolean) => void;
  recordAdaptive: (outcome: AttemptOutcome) => PuzzleState | null;
  onAttemptRecorded?: (accepted: boolean, firstTry?: boolean) => void;
  scheduleOpponentReply: ReturnType<typeof useOpponentReply>;
  playSound: (san: string, captured?: boolean) => void;
  setShowSolution: (show: boolean) => void;
  setFen: (fen: string) => void;
  setBoardKey: Dispatch<SetStateAction<number>>;
  setTentative: (tentative: Tentative | null) => void;
  setChecking: (checking: boolean) => void;
  setMessage: (message: string) => void;
  setVerdict: (verdict: MoveClass | null) => void;
  setAttemptScore: (score: number | null) => void;
  setFinished: (finished: boolean) => void;
  setWrong: (wrong: WrongAttempt | null) => void;
  setPlayedPv: (pv: string[] | null) => void;
  setLessonTip: (tip: string | null) => void;
}) {
  /** Success recorded only once per exercise (statistics, adaptive review); `firstTry`: no failed attempt or hint. */
  function recordSuccess(seconds: number) {
    const firstTry = !attemptRecordedRef.current && hintLevel === 0;
    // Found with the help of hints or the displayed solution (same threshold as the adaptive review): the move is played, but the success is not counted.
    const unaided = hintLevel < ASSISTED_HINT_LEVEL && !showSolution;
    if (replayed) return;
    recordPractice(unaided);
    if (!attemptRecordedRef.current) {
      recordAdaptive({ ok: true, hints: hintLevel, solutionShown: false, seconds });
      attemptRecordedRef.current = true;
    }
    onAttemptRecorded?.(unaided, firstTry);
  }

  /** Failure recorded only once per exercise. */
  function recordFailure(seconds: number) {
    if (attemptRecordedRef.current) return;
    recordPractice(false);
    recordAdaptive({ ok: false, hints: hintLevel, solutionShown: false, seconds });
    attemptRecordedRef.current = true;
    onAttemptRecorded?.(false);
  }

  /** Bank problem: the solution is known, so no engine. A mate is always accepted; the opponent's reply is played on its own. */
  function submitPuzzleMove(played: ReturnType<Chess["move"]>, position: Chess, seconds: number) {
    const solution = move.pv;
    const nextFen = position.fen();
    const before = loadPuzzleState().rating;
    if (uciForMove(played) !== solution[stepIndex * 2] && !position.isCheckmate()) {
      let after: PuzzleState | null = null;
      if (!attemptRecordedRef.current) {
        after = recordAdaptive({ ok: false, hints: hintLevel, solutionShown: false, seconds });
        attemptRecordedRef.current = true;
        onAttemptRecorded?.(false);
      }
      setWrong({ refutationUci: null, marks: [], balance: null });
      setVerdict("mistake");
      setAttemptScore(null);
      setMessage(move.repertoire ? L(`${played.san} n’est pas le coup de ton répertoire. Annule-le et cherche encore.`, `${played.san} is not your repertoire move. Undo it and keep looking.`) : `${L(`${played.san} n’est pas le bon coup. Annule-le et cherche encore.`, `${played.san} is not the right move. Undo it and keep looking.`)}${puzzleRatingDelta(after, before)}`);
      attemptStartedRef.current = Date.now();
      return;
    }
    const reply = solution[stepIndex * 2 + 1];
    if (position.isCheckmate() || !reply) {
      const firstTry = !attemptRecordedRef.current && hintLevel === 0;
      let after: PuzzleState | null = null;
      if (!attemptRecordedRef.current) {
        after = recordAdaptive({ ok: true, hints: hintLevel, solutionShown: false, seconds });
        attemptRecordedRef.current = true;
      }
      if (!replayed) onAttemptRecorded?.(hintLevel < ASSISTED_HINT_LEVEL && !showSolution, firstTry);
      setVerdict("best");
      setAttemptScore(null);
      setWrong(null);
      setFinished(true);
      setMessage(move.repertoire ? L(`${played.san} : c’est bien ton coup de répertoire.`, `${played.san}: that is indeed your repertoire move.`) : `${L(`${played.san} : problème résolu.`, `${played.san}: problem solved.`)}${puzzleRatingDelta(after, before)}`);
      return;
    }
    setChecking(true);
    setMessage(opponentTurn());
    scheduleOpponentReply({ fromFen: nextFen, uci: reply, stepIndex, nextExpectedUci: solution[(stepIndex + 1) * 2] ?? null, message: (san) => L(`L’adversaire a répondu ${san}. Trouve la suite !`, `Your opponent replied ${san}. Find the follow-up!`) });
  }

  /** Forced-mate sequence: the opponent replies on its own. Returns `false` if no reply is available (the exercise then ends on the player's move). */
  function continueMateSequence({ candidate, candidatePosition, candidateFen, fallbackOpponentUci, remainingMate }: {
    candidate: EngineEval;
    candidatePosition: Chess;
    candidateFen: string;
    fallbackOpponentUci: string | undefined;
    remainingMate: number | null | undefined;
  }): boolean {
    const opponentMoveData = getNextOpponentMove(candidate, candidatePosition, fallbackOpponentUci);
    if (!opponentMoveData) return false;
    setMessage(opponentTurn());
    scheduleOpponentReply({
      fromFen: candidateFen,
      uci: opponentMoveData.uci,
      stepIndex,
      // Forecast of the next move expected from the player
      nextExpectedUci: candidate.pv?.[1] || move.pv?.[(stepIndex + 1) * 2] || null,
      remainingMate: remainingMate || null,
      message: (san) => L(`L’adversaire a répondu ${san}. ${remainingMate ? `Mat en ${remainingMate} restant : ` : ""}trouve la suite !`, `Your opponent replied ${san}. ${remainingMate ? `Mate in ${remainingMate} to go: ` : ""}${remainingMate ? "find" : "Find"} the follow-up!`),
      onUnplayable: () => {
        setFinished(true);
        setMessage(L("Jusqu’au bout, et proprement. Exercice réussi.", "Right to the end, and cleanly. Exercise completed."));
      },
    });
    return true;
  }

  /** End of the exercise on an accepted move: records the success and explains the move. */
  function completeWithAcceptedMove({ played, comparison, candidate, candidateWhitePov, thinkingSeconds }: {
    played: ReturnType<Chess["move"]>;
    comparison: ReturnType<typeof compareCandidate>;
    candidate: EngineEval;
    candidateWhitePov: number | null;
    thinkingSeconds: number;
  }) {
    recordSuccess(thinkingSeconds);
    setVerdict(comparison.isBest ? "best" : "good");
    setAttemptScore(candidateWhitePov);
    setWrong(null);
    setFinished(true);

    // The “why” of the move played (the start of the explanation, “Cxd5 :”, repeats the move already named).
    const playedUci = uciForMove(played);
    setPlayedPv(comparison.isBest && !inMateSequence && playedUci !== (stepExpectedUci ?? move.bestUci) && candidate.pv.length > 0 ? [playedUci, ...candidate.pv] : null);
    const explanation = solutionExplanation(currentStepFen, playedUci, move.pv, !comparison.isBest) ?? "";
    setMessage(acceptedMoveMessage(played.san, comparison, explanation, uciToSan(currentStepFen, stepExpectedUci ?? move.bestUci ?? move.pv?.[0])));
  }

  /** Unacceptable move: records the failure and displays the coach's verdict. */
  function rejectMove({ played, candidateFen, reference, candidate, comparison, candidateWhitePov, thinkingSeconds, offMateLine, mateTarget, candidateMateLength }: {
    played: ReturnType<Chess["move"]>;
    candidateFen: string;
    reference: EngineEval;
    candidate: EngineEval;
    comparison: ReturnType<typeof compareCandidate>;
    candidateWhitePov: number | null;
    thinkingSeconds: number;
    offMateLine: boolean;
    mateTarget: number | null;
    candidateMateLength: number | null;
  }) {
    recordFailure(thinkingSeconds);

    const feedback = rejectedMoveFeedback({ move, theme: context?.theme, played, currentStepFen, candidateFen, reference, candidate, comparison, inMateSequence, stepExpectedUci, stepIndex, question, questionAnswered, revealUnused, offMateLine, mateTarget, candidateMateLength });
    setMessage(feedback.message);
    setVerdict(feedback.verdict);
    setAttemptScore(candidateWhitePov);
    setLessonTip(feedback.lessonTip);
    setWrong(feedback.wrong);
    attemptStartedRef.current = Date.now();
  }

  /** Engine check failed: the attempt is not counted and the piece goes back to its square. */
  function abortAttempt() {
    // The piece goes back to its square: neither badge nor last move must remain from the cancelled move.
    setFen(currentStepFen);
    setTentative(tentative);
    setVerdict(null);
    setAttemptScore(null);
    setFinished(false);
    setBoardKey((key) => key + 1);
    setMessage(
      L("La vérification moteur n’a pas abouti. La tentative n’est pas comptabilisée. Réessaie ou consulte la solution.", "The engine check did not complete. The attempt is not counted. Try again or look at the solution."),
    );
  }

  async function submitMove(
    sourceSquare: string,
    targetSquare: string,
    promotion?: string,
  ): Promise<void> {
    if (locked || (showSolution && lineIndex !== null && lineIndex >= 0)) return;
    if (exploring) return explorePlay(sourceSquare, targetSquare, promotion);

    if (showSolution) setShowSolution(false);
    const candidatePosition = new Chess(currentStepFen);
    let played;

    try {
      played = candidatePosition.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: promotion ?? "q",
      });
    } catch {
      return;
    }

    if (!played) return;

    const candidateFen = candidatePosition.fen();
    const thinkingSeconds = round1((Date.now() - attemptStartedRef.current) / 1000);

    setFen(candidateFen);
    setTentative({
      uci: uciForMove(played),
      capture: played.captured && played.captured !== "k" ? (played.captured as CapturedPieceType) : null,
    });
    playSound(played.san, Boolean(played.captured));

    if (move.puzzle || move.repertoire) return submitPuzzleMove(played, candidatePosition, thinkingSeconds);

    // If the player delivers checkmate directly:
    if (candidatePosition.isCheckmate()) {
      recordSuccess(thinkingSeconds);
      setAttemptScore(move.color === "w" ? 100000 : -100000);
      setVerdict("best");
      setFinished(true);
      setMessage(L("Échec et mat !", "Checkmate!"));
      return;
    }

    setChecking(true);
    setMessage(inMateSequence ? L("Vérification de la suite…", "Checking the continuation…") : L("Comparaison avec Stockfish en cours…", "Comparing with Stockfish…"));

    let engine: EngineLease | null = null;

    try {
      engine = acquireEngine();

      const reference = await engine.evaluate(currentStepFen, EXERCISE_DEPTH, undefined, true);
      const candidate = await engine.evaluate(candidateFen, EXERCISE_DEPTH, undefined, true);
      // The engine score is from the point of view of the side to move in `candidateFen`.
      const candidateWhitePov = whitePovScore(candidate.scoreCp, candidateFen);

      const comparison = compareCandidate(
        reference,
        candidate,
        uciForMove(played),
        stepExpectedUci,
      );

      // Fallback opponent move taken from the initial analysis's PV (if candidate.pv is truncated)
      const fallbackOpponentUci = move.pv?.[stepIndex * 2 + 1];

      // Determines whether a forced mate is in progress or under way (including distant mates detected during the initial analysis)
      const isForcedMate = inMateSequence || isForcedMateSequence(reference, candidate, move.evalBeforeMate);
      const remainingMate = getRemainingMateMoves(candidate, reference, move.evalBeforeMate, stepIndex);

      // Mate exercise: only the main line (PV of the initial analysis) is expected. Another move is accepted
      // only if it keeps an equally fast mate; otherwise we warn that it is not the right path, without calling it bad.
      const { mateTarget, candidateMateLength, offMateLine } = mateLineStatus({ move, stepIndex, stepExpectedUci, playedUci: uciForMove(played), candidate });

      if (comparison.acceptable && !offMateLine) {
        if (isForcedMate && !candidatePosition.isGameOver() && continueMateSequence({ candidate, candidatePosition, candidateFen, fallbackOpponentUci, remainingMate })) return;

        // End of the exercise (no mate sequence continues, or the game is over)
        completeWithAcceptedMove({ played, comparison, candidate, candidateWhitePov, thinkingSeconds });
      } else {
        // Coup non acceptable
        rejectMove({ played, candidateFen, reference, candidate, comparison, candidateWhitePov, thinkingSeconds, offMateLine, mateTarget, candidateMateLength });
      }

    } catch (error) {
      console.error(error);
      abortAttempt();
    } finally {
      engine?.release();
      if (!opponentReplyTimeoutRef.current) {
        setChecking(false);
      }
    }
  }
  return { submitMove };
}
