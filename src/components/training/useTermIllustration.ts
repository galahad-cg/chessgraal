import { useCallback, useRef, useState } from "react";
import { soundKindForMove, type BoardSoundKind } from "../../lib/boardSound";
import type { LineStep } from "../../lib/hints";
import { tacticIllustration, type TacticContext, type TacticIllustration } from "../../lib/tacticIllustration";
import type { Tentative, WrongAttempt } from "./exerciseTypes";

/** Bubble term touched (fork, pin, discovery…): the move is played on the board and its arrows are drawn there. */
export function useTermIllustration({ fen, lineSteps, lineIndex, lineStartFen, tentative, finished, wrong, currentStepFen, expectedUci, playBoardSound }: {
  fen: string;
  lineSteps: LineStep[] | null | undefined;
  lineIndex: number | null;
  lineStartFen: string;
  tentative: Tentative | null;
  finished: boolean;
  wrong: WrongAttempt | null;
  currentStepFen: string;
  /** Best move expected in the position to play. */
  expectedUci: string | null | undefined;
  playBoardSound: (kind?: BoardSoundKind) => void;
}) {
  const [termShown, setTermShown] = useState<TacticIllustration | null>(null);
  const termContexts = useRef<TacticContext[]>([]);
  const termFen = useRef(fen);
  termFen.current = fen;
  const lineStep = lineSteps && lineIndex !== null && lineIndex >= 0 ? lineSteps[lineIndex] : null;
  termContexts.current = lineStep && lineSteps && lineIndex !== null
    ? [{ fen: lineIndex > 0 ? lineSteps[lineIndex - 1].fen : lineStartFen, uci: lineStep.uci }]
    : [
        ...(tentative && (finished || wrong) ? [{ fen: currentStepFen, uci: tentative.uci }] : []),
        ...(expectedUci ? [{ fen: currentStepFen, uci: expectedUci }] : []),
        ...(wrong?.refutationUci ? [{ fen, uci: wrong.refutationUci }] : []),
      ];
  const onTermOpen = useCallback((term: string, line: string | null) => {
    const shown = line ? tacticIllustration(term, line, termContexts.current) : null;
    setTermShown(shown);
    if (shown && shown.fen !== termFen.current) playBoardSound(soundKindForMove(shown.san, shown.captured));
    return shown !== null;
  }, [playBoardSound]);
  return { termShown, onTermOpen };
}
