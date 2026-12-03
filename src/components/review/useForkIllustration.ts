import { useCallback, useEffect, useRef, useState } from "react";
import { soundKindForMove, type BoardSoundKind } from "../../lib/boardSound";
import { tacticIllustration, type TacticContext, type TacticIllustration } from "../../lib/tacticIllustration";
import type { ReviewMove } from "../../lib/types";

/**
 * « Fourchette » (or another tactical term) touched in Galahad's bubble: the board plays the move that creates it and draws the attacks.
 * The illustration disappears when the move or variation changes.
 */
export function useForkIllustration({ currentMove, gameFen, index, lineSelected, linePly, playBoardSound }: {
  currentMove: ReviewMove | null;
  /** Game position displayed (after the current move). */
  gameFen: string;
  index: number;
  lineSelected: number | null;
  linePly: number;
  playBoardSound: (kind?: BoardSoundKind) => void;
}) {
  const [forkArrows, setForkArrows] = useState<TacticIllustration | null>(null);
  const forkContexts = useRef<TacticContext[]>([]);
  const gameFenRef = useRef("");
  gameFenRef.current = gameFen;
  forkContexts.current = currentMove
    ? [{ fen: currentMove.fenBefore, uci: currentMove.uci }, ...(currentMove.bestUci ? [{ fen: currentMove.fenBefore, uci: currentMove.bestUci }] : []), ...(currentMove.refutationUci ? [{ fen: currentMove.fenAfter, uci: currentMove.refutationUci }] : [])]
    : [];
  const onTermOpen = useCallback((term: string, line: string | null) => {
    const fork = line ? tacticIllustration(term, line, forkContexts.current) : null;
    setForkArrows(fork);
    // The move is played on the board (with its sound) unless it is already there.
    if (fork && fork.fen !== gameFenRef.current) playBoardSound(soundKindForMove(fork.san, fork.captured));
    return fork !== null;
  }, [playBoardSound]);
  useEffect(() => setForkArrows(null), [index, lineSelected, linePly]);
  return { forkArrows, onTermOpen };
}
