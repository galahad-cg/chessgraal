import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { AttemptOutcome, HintLevel } from "../../lib/adaptive";
import type { PuzzleState } from "../../lib/puzzles";
import type { MoveClass, ReviewMove } from "../../lib/types";
import { round1 } from "../../lib/numbers";
import type { Tentative, WrongAttempt } from "./exerciseTypes";
import { solutionAnnouncement } from "./exerciseMessages";

/** Exercise commands: show the solution, start over, undo the wrong move. */
export function useExerciseControls({
  move, resetStart, finished, hintLevel, currentStepFen, stepExpectedUci, opponentReplyTimeoutRef, attemptStartedRef, attemptRecordedRef,
  recordAdaptive, clearAnnotations,
  setFen, setBoardKey, setMessage, setFinished, setExploring,
  setVerdict, setWrong, setAttemptScore, setPlayedPv, setShowSolution, setHintLevel, setTentative, setRetried, setReplayed,
}: {
  move: ReviewMove;
  /** Restores the starting position (possibly faded), the mate counter, the last-move arrow and the welcome message. */
  resetStart: () => void;
  finished: boolean;
  hintLevel: HintLevel;
  currentStepFen: string;
  stepExpectedUci: string | null;
  opponentReplyTimeoutRef: MutableRefObject<number | null>;
  attemptStartedRef: MutableRefObject<number>;
  attemptRecordedRef: MutableRefObject<boolean>;
  recordAdaptive: (outcome: AttemptOutcome) => PuzzleState | null;
  clearAnnotations: () => void;
  setFen: (fen: string) => void;
  setBoardKey: Dispatch<SetStateAction<number>>;
  setMessage: (message: string) => void;
  setFinished: (finished: boolean) => void;
  setExploring: (exploring: boolean) => void;
  setVerdict: (verdict: MoveClass | null) => void;
  setWrong: (wrong: WrongAttempt | null) => void;
  setAttemptScore: (score: number | null) => void;
  setPlayedPv: (pv: string[] | null) => void;
  setShowSolution: (show: boolean) => void;
  setHintLevel: (level: HintLevel) => void;
  setTentative: (tentative: Tentative | null) => void;
  setRetried: (retried: boolean) => void;
  setReplayed: (replayed: boolean) => void;
}) {
  function revealSolution() {
    // Seeing the solution without having succeeded counts as a failure for review scheduling.
    if (!finished && !attemptRecordedRef.current) {
      recordAdaptive({
        ok: false,
        hints: hintLevel,
        solutionShown: true,
        seconds: round1((Date.now() - attemptStartedRef.current) / 1000),
      });
      attemptRecordedRef.current = true;
    }
    setShowSolution(true);

    setMessage(solutionAnnouncement(move, currentStepFen, stepExpectedUci));
  }

  function restartExercise() {
    if (opponentReplyTimeoutRef.current !== null) {
      window.clearTimeout(opponentReplyTimeoutRef.current);
      opponentReplyTimeoutRef.current = null;
    }
    if (finished) {
      setReplayed(true);
      attemptRecordedRef.current = true;
    }
    resetStart();
    setBoardKey((key) => key + 1);
    setFinished(false);
    setExploring(false);
    setVerdict(null);
    setWrong(null);
    setAttemptScore(null);
    setPlayedPv(null);
    setShowSolution(false);
    setHintLevel(0);
    setRetried(true);
    clearAnnotations();
    attemptStartedRef.current = Date.now();
  }

  /** Undoes the displayed wrong move and returns to the position to play. */
  function undoWrongMove() {
    setFen(currentStepFen);
    setBoardKey((key) => key + 1);
    setWrong(null);
    setAttemptScore(null);
    setVerdict(null);
    setTentative(null);
    setMessage("");
    setRetried(true);
    attemptStartedRef.current = Date.now();
  }

  return { revealSolution, restartExercise, undoWrongMove };
}
