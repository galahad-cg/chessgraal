import type { MutableRefObject } from "react";
import { Chess } from "chess.js";
import type { CapturedPieceType } from "../../lib/captured";
import { applyUci } from "../../lib/exerciseSequence";
import type { Tentative } from "./exerciseTypes";

/**
 * Opponent's reply in a sequence (problem or forced mate): played on its own after a short delay,
 * then the exercise waits for the continuation. The timer lives in `timeoutRef`, which the panel cancels when the exercise changes.
 */
export function useOpponentReply({ timeoutRef, setFen, setCurrentStepFen, setStepIndex, setStepExpectedUci, setMateMovesRemaining, setTentative, setMessage, setChecking, playSound }: {
  timeoutRef: MutableRefObject<number | null>;
  setFen: (fen: string) => void;
  setCurrentStepFen: (fen: string) => void;
  setStepIndex: (index: number) => void;
  setStepExpectedUci: (uci: string | null) => void;
  setMateMovesRemaining: (remaining: number | null) => void;
  setTentative: (tentative: Tentative | null) => void;
  setMessage: (message: string) => void;
  setChecking: (checking: boolean) => void;
  playSound: (san: string, captured?: boolean) => void;
}) {
  /**
   * `remainingMate`: undefined = do not touch the mate counter (problems); otherwise the value to display.
   * `onUnplayable`: called if the reply cannot be played (game over).
   * `onPlayed`: called with the position after the reply (an endgame checks there whether the game is over).
   */
  return function scheduleOpponentReply({ fromFen, uci, stepIndex, nextExpectedUci, remainingMate, message, onUnplayable, onPlayed }: {
    fromFen: string;
    uci: string;
    stepIndex: number;
    nextExpectedUci: string | null;
    remainingMate?: number | null;
    message: (san: string) => string;
    onUnplayable?: () => void;
    onPlayed?: (position: Chess) => void;
  }) {
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null;
      const replyPosition = new Chess(fromFen);
      const opponentPlayed = applyUci(replyPosition, uci);
      if (opponentPlayed) {
        const nextFen = replyPosition.fen();
        setFen(nextFen);
        setCurrentStepFen(nextFen);
        setStepIndex(stepIndex + 1);
        // `remainingMate` already counts the player's remaining moves after their move: the opponent's reply consumes none.
        if (remainingMate !== undefined) setMateMovesRemaining(remainingMate);
        setStepExpectedUci(nextExpectedUci);
        setTentative({ uci, capture: opponentPlayed.captured && opponentPlayed.captured !== "k" ? (opponentPlayed.captured as CapturedPieceType) : null });
        playSound(opponentPlayed.san, Boolean(opponentPlayed.captured));
        setMessage(message(opponentPlayed.san));
        onPlayed?.(replyPosition);
      } else onUnplayable?.();
      setChecking(false);
    }, 550);
  };
}
