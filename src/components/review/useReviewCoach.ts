import { useDeferredValue, useEffect, useMemo, useSyncExternalStore } from "react";
import type { Dispatch, SetStateAction } from "react";
import { prepareReviewCoach, reviewCoachInput, usePositionCoach } from "../PositionCoach";
import type { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { useCalmValue } from "../../hooks/useCalmValue";
import { useLineAutoplay } from "../../hooks/useLineAutoplay";
import { isRepeating, subscribeHold } from "../../lib/press";
import type { ReviewMove } from "../../lib/types";

/** Moves that follow each other faster than this (button held down, arrows): Galahad comments only on the last one. */
const COACH_QUIET_MS = 160;

/**
 * Galahad in the Review: what he comments on (open variation, otherwise explored move, otherwise game move),
 * the comment computed off the board's path, the background preparation and the click on his avatar that plays the variation.
 */
export function useReviewCoach({ showCoach, skipMove, guessMasked, index, depth, moves, currentMove, playerColor, reviewPositionFen, candidates, exploration, explorationLine, explorationAfterFen, explorationPly, setExplorationPly, previewPly }: {
  showCoach: boolean;
  /** Game move by an opponent (depending on the setting): Galahad only reacts to it (the Review shows his avatar alone): no variations or arrows, the clickable variation on his avatar is cut. Free exploration from that position is still commented. */
  skipMove: boolean;
  guessMasked: boolean;
  index: number;
  depth: number;
  moves: ReviewMove[];
  currentMove: ReviewMove | null;
  playerColor: "w" | "b";
  reviewPositionFen: string;
  candidates: ReturnType<typeof useCandidateLines>;
  exploration: ReturnType<typeof useBoardExploration>;
  explorationLine: NonNullable<ReturnType<typeof useBoardExploration>["lastMove"]>["evalAfter"] | null;
  explorationAfterFen: string | undefined;
  explorationPly: number | null;
  setExplorationPly: Dispatch<SetStateAction<number | null>>;
  previewPly: number | null;
}) {
  const lastExplorationMove = exploration.lastMove;
  const hasExplorationMoves = exploration.moves.length > 0;
  // Galahad comments on the open variation, otherwise the explored move, otherwise the game move.
  const coachInput = useMemo(() => {
    const silent = { fen: "", lines: [], selected: null };
    if (!showCoach || guessMasked) return silent;
    if (candidates.selected !== null) return { fen: reviewPositionFen, lines: candidates.lines, selected: candidates.selected, ply: candidates.ply, playerColor };
    if (previewPly !== null && explorationLine && lastExplorationMove) return { fen: lastExplorationMove.fenAfter, lines: [explorationLine], selected: 0, ply: previewPly, playerColor };
    if (lastExplorationMove) {
      const { fenBefore, fenAfter, uci, evalBefore, evalAfter, classification } = lastExplorationMove;
      return { fen: fenAfter, lines: evalAfter ? [evalAfter] : [], reference: evalBefore, selected: null, played: { fenBefore, uci, classification } };
    }
    return currentMove ? reviewCoachInput(currentMove, depth, playerColor, moves[moves.indexOf(currentMove) - 1]) : silent;
  }, [showCoach, guessMasked, candidates.selected, candidates.lines, candidates.ply, reviewPositionFen, playerColor, lastExplorationMove, explorationLine, previewPly, currentMove, depth, moves]);
  // The board changes move right away; the comment (heavier computation) follows in a non-blocking render,
  // and only once navigation has stopped when moves are scrolled quickly.
  const coachKey = `${index}|${candidates.selected}|${candidates.ply}|${lastExplorationMove?.fenAfter ?? ""}|${previewPly ?? ""}`;
  // The input travels with its key: the comment, computed one render later, is known to belong to such a move (see `coachFresh`).
  const keyedInput = useMemo(() => ({ input: coachInput, key: coachKey }), [coachInput, coachKey]);
  const [calmCoachInput, coachWaiting] = useCalmValue(keyedInput, coachKey, COACH_QUIET_MS);
  const shown = useDeferredValue(calmCoachInput);
  const coachInfo = usePositionCoach(shown.input);
  /** False for the frame or two where the comment still belongs to the previous move: what is added around it (motif, badge…) must not change before it does. */
  const coachFresh = shown.key === coachKey;
  // Moves scrolling by (button held down, arrows in bursts): no bubble, Galahad waits for the move where we stop.
  // During the press itself, he keeps quiet: he starts speaking only once the button is released.
  // Only `repeating` is tracked here: a click (press then release) does not re-render the whole Review; PositionCoach tracks `held` itself.
  const repeating = useSyncExternalStore(subscribeHold, isRepeating);
  const coachScrubbing = coachWaiting || repeating;
  // Once the game is analysed, Galahad prepares in the background what he will say about each move, starting from the displayed move:
  // changing move then finds its comment ready. Restarted only if the game or the depth changes.
  useEffect(() => {
    if (!showCoach) return;
    return prepareReviewCoach(moves, Math.max(0, index - 1), depth, playerColor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCoach, moves, depth, playerColor]);

  // Click on Galahad: the first move of the variation is played, the rest is browsed with the ‹ › arrows; the cross closes it.
  // In free exploration, the variation is that of the explored move (what Galahad comments on), not those of the game position.
  const explorationSource = useMemo(() => ({
    lines: explorationLine ? [explorationLine] : [],
    selected: explorationPly === null ? null : 0,
    ply: explorationPly ?? 0,
    fen: explorationAfterFen ?? "",
    pendingIndex: null,
    rootShown: true,
    showLine: (_index: number, ply: number) => setExplorationPly(ply),
    returnTo: (index: number | null, ply: number) => setExplorationPly(index === null ? null : ply),
  }), [explorationLine, explorationPly, explorationAfterFen, setExplorationPly]);
  const avatarAction = useLineAutoplay({
    candidates: hasExplorationMoves ? explorationSource : candidates, coachInfo, available: Boolean(currentMove) && !skipMove && !guessMasked && showCoach,
  });
  return { coachInfo, coachScrubbing, coachFresh, avatarAction };
}
