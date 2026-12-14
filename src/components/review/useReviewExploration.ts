import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { soundKindForMove, type BoardSoundKind } from "../../lib/boardSound";
import type { getCapturedPieces } from "../../lib/captured";
import { replayLine } from "../../lib/hints";
import type { ReviewMove } from "../../lib/types";

/** Variation from which the first move played by hand started (to return to it when going back). */
export type BranchOrigin = { line: number; ply: number; fen: string };

/**
 * Free exploration of the Review (moves played on the board) and computed continuation of the explored move, which is opened by clicking on Galahad.
 * A move played in a Stockfish variation starts from it: the variation becomes an exploration.
 */
export function useReviewExploration({ currentMove, currentFen, mainLineCaptured, beforeMoveCaptured, depth, candidates, positionKey, playBoardSound, onChange, setExploring }: {
  currentMove: ReviewMove | null;
  currentFen: string;
  mainLineCaptured: ReturnType<typeof getCapturedPieces>;
  beforeMoveCaptured: ReturnType<typeof getCapturedPieces>;
  depth: number;
  candidates: ReturnType<typeof useCandidateLines>;
  positionKey: object;
  playBoardSound: (kind?: BoardSoundKind) => void;
  /** An explored move changes the position: “Masquer les coups” mode starts again from zero. */
  onChange: () => void;
  /** During an exploration, the computation of the game's variations is suspended. */
  setExploring: Dispatch<SetStateAction<boolean>>;
}) {
  const lineFen = candidates.lineFen;
  // Click on Galahad during exploration: the continuation of the explored move (its computed variation) opens; displayed half-move, null outside a variation.
  const [explorationPly, setExplorationPly] = useState<number | null>(null);
  const branchOrigin = useRef<BranchOrigin | null>(null);
  const exploration = useBoardExploration({
    baseFen: currentMove?.fenAfter ?? currentFen,
    baseCaptured: mainLineCaptured,
    depth,
    disabled: explorationPly !== null,
    reference: candidates.extraFrom > 0 && candidates.lines[0] ? { fen: candidates.fen, line: candidates.lines[0] } : null,
    // A move played in a Stockfish variation starts from it: the variation becomes an exploration (“pourquoi ce coup était le meilleur”).
    branch: lineFen !== null && candidates.selectedLine ? {
      fen: lineFen,
      captured: beforeMoveCaptured,
      moves: () => (replayLine(candidates.fen, candidates.selectedLine!.pv.slice(0, candidates.ply)) ?? []).map((move) => ({
        uci: `${move.from}${move.to}${move.promotion ?? ""}`, san: move.san, from: move.from, to: move.to, color: move.color, fenBefore: move.before, fenAfter: move.after,
      })),
    } : null,
    onBranch: () => {
      if (candidates.selected !== null) branchOrigin.current = { line: candidates.selected, ply: candidates.ply, fen: candidates.fen };
      candidates.exitLine();
    },
    resetKey: positionKey,
    playBoardSound,
    onChange,
  });
  const lastExplorationMove = exploration.lastMove;
  const hasExplorationMoves = exploration.moves.length > 0;
  useEffect(() => setExploring(hasExplorationMoves), [hasExplorationMoves, setExploring]);
  useEffect(() => { if (!hasExplorationMoves) branchOrigin.current = null; }, [hasExplorationMoves]);
  const computedLine = lastExplorationMove?.evalAfter?.pv.length ? lastExplorationMove.evalAfter : null;
  const explorationAfterFen = lastExplorationMove?.fenAfter;
  // That continuation carried on past its end.
  const [extended, setExtended] = useState<{ at: string; pv: string[] }>({ at: "", pv: [] });
  const explorationLine = useMemo(
    () => (computedLine && extended.at === explorationAfterFen && extended.pv.length > computedLine.pv.length ? { ...computedLine, pv: extended.pv } : computedLine),
    [computedLine, extended, explorationAfterFen],
  );
  useEffect(() => setExplorationPly(null), [explorationAfterFen]);
  // Successive positions of the explored move's continuation (the move played from each is in `moves`).
  const explorationReplay = useMemo(() => {
    if (!explorationLine || !explorationAfterFen) return null;
    const moves = replayLine(explorationAfterFen, explorationLine.pv);
    return moves && { moves, fens: [explorationAfterFen, ...moves.map((move) => move.after)] };
  }, [explorationLine, explorationAfterFen]);
  const previewPly = explorationPly !== null && explorationReplay ? Math.min(explorationPly, explorationReplay.moves.length) : null;
  const previewFen = previewPly !== null ? explorationReplay!.fens[previewPly] : null;
  useEffect(() => {
    const move = previewPly ? explorationReplay?.moves[previewPly - 1] : undefined;
    if (move) playBoardSound(soundKindForMove(move.san, Boolean(move.captured)));
    // One sound per displayed half-move, not at every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewPly]);
  /** At the end of the explored move's continuation: carries it on with `more` and shows the first of these moves. */
  const extendExploration = (more: string[]) => {
    if (!explorationLine || !explorationAfterFen || !explorationReplay || !more.length) return;
    setExtended({ at: explorationAfterFen, pv: [...explorationLine.pv.slice(0, explorationReplay.moves.length), ...more] });
    setExplorationPly(explorationReplay.moves.length + 1);
  };
  return { exploration, explorationPly, setExplorationPly, branchOrigin, explorationLine, explorationAfterFen, explorationReplay, previewPly, previewFen, extendExploration };
}
