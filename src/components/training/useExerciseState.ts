import { useEffect, useRef, useState } from "react";
import type { HintLevel } from "../../lib/adaptive";
import type { MoveClass, ReviewMove } from "../../lib/types";
import type { WrongAttempt } from "./exerciseTypes";

/** Basic state of an exercise: position, coach message, verdict, attempt in progress and tracking of a forced-mate sequence. */
export function useExerciseState(move: ReviewMove) {
  const [fen, setFen] = useState(move.fenBefore);
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const [hintLevel, setHintLevel] = useState<HintLevel>(0);
  const [showSolution, setShowSolution] = useState(false);
  // Exercise already succeeded: « Réessayer » resets `finished` to zero but the follow-up buttons must stay.
  const [solved, setSolved] = useState(false);
  // Remounts the board when the position is brought back: the library's internal state (dragged move, castling) does not always resynchronise.
  const [boardKey, setBoardKey] = useState(0);
  const [verdict, setVerdict] = useState<MoveClass | null>(null);
  // Wrong move displayed on the board until « Réessayer »; refutationUci = best opponent reply (red arrow).
  const [wrong, setWrong] = useState<WrongAttempt | null>(null);
  const [finished, setFinished] = useState(false);
  // Board frozen during the check and once the verdict is displayed.
  // The displayed solution does not lock the board: the move can be played right away (the attempt is already counted as failed).
  useEffect(() => {
    if (finished) setSolved(true);
  }, [finished]);
  /** Score of the position after the attempted move, from White's point of view; the bar reveals it only after the reply. */
  const [attemptScore, setAttemptScore] = useState<number | null>(null);
  // Thinking time: measured from the display of the position (or from the last failed attempt).
  const attemptStartedRef = useRef(Date.now());
  // At most one « solution displayed » attempt counted per exercise, and only if nothing was recorded before.
  const attemptRecordedRef = useRef(false);

  // Tracking of a multi-move sequence (for forced mates in N moves)
  const [currentStepFen, setCurrentStepFen] = useState(move.fenBefore);
  const [stepIndex, setStepIndex] = useState(0);
  const [stepExpectedUci, setStepExpectedUci] = useState<string | null>(move.bestUci ?? move.pv?.[0] ?? null);
  // Beyond the first move, we are necessarily in a forced-mate sequence.
  const inMateSequence = stepIndex > 0;
  const [mateMovesRemaining, setMateMovesRemaining] = useState<number | null>(null);
  const opponentReplyTimeoutRef = useRef<number | null>(null);

  return {
    fen, setFen, message, setMessage, checking, setChecking, hintLevel, setHintLevel, showSolution, setShowSolution,
    solved, setSolved, boardKey, setBoardKey, verdict, setVerdict, wrong, setWrong, finished, setFinished, attemptScore, setAttemptScore,
    attemptStartedRef, attemptRecordedRef, currentStepFen, setCurrentStepFen, stepIndex, setStepIndex, stepExpectedUci, setStepExpectedUci,
    inMateSequence, mateMovesRemaining, setMateMovesRemaining, opponentReplyTimeoutRef,
  };
}
