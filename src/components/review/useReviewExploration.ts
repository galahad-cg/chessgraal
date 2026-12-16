import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { lineMoveVerdict, useLineEvaluation } from "../../hooks/useLineEvaluation";
import { nextLineArrow } from "../../lib/lineArrow";
import { soundKindForMove, type BoardSoundKind } from "../../lib/boardSound";
import type { getCapturedPieces } from "../../lib/captured";
import { replayLine } from "../../lib/hints";
import type { ReviewMove } from "../../lib/types";

/** Variation from which the first move played by hand started (to return to it when going back). */
export type BranchOrigin = { line: number; ply: number; fen: string };

/** Position reached by the moves played on the board, the one its last move was played from, and whether that move has been judged. */
export type Explored = { fen: string; from: string; judged: boolean };

/**
 * Free exploration of the Review (moves played on the board) and computed continuation of the explored move, which is opened by clicking on Galahad.
 * A move played in a Stockfish variation starts from it: the variation becomes an exploration.
 */
export function useReviewExploration({ currentMove, currentFen, mainLineCaptured, beforeMoveCaptured, depth, candidates, onExploredLine, positionKey, playBoardSound, setExplored, follow }: {
  currentMove: ReviewMove | null;
  currentFen: string;
  mainLineCaptured: ReturnType<typeof getCapturedPieces>;
  beforeMoveCaptured: ReturnType<typeof getCapturedPieces>;
  depth: number;
  candidates: ReturnType<typeof useCandidateLines>;
  /** The variations on screen are those of the explored position, no longer those of the game. */
  onExploredLine: boolean;
  positionKey: object;
  playBoardSound: (kind?: BoardSoundKind) => void;
  /** The variations follow the explored position (null: the game's). */
  setExplored: Dispatch<SetStateAction<Explored | null>>;
  /** Takes the game's next move played on the board: the game goes on. */
  follow: (uci: string) => boolean;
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
      append: onExploredLine,
      moves: () => (replayLine(candidates.fen, candidates.selectedLine!.pv.slice(0, candidates.ply)) ?? []).map((move) => ({
        uci: `${move.from}${move.to}${move.promotion ?? ""}`, san: move.san, from: move.from, to: move.to, color: move.color, fenBefore: move.before, fenAfter: move.after,
      })),
    } : null,
    onBranch: () => {
      if (!onExploredLine && candidates.selected !== null) branchOrigin.current = { line: candidates.selected, ply: candidates.ply, fen: candidates.fen };
      candidates.exitLine();
    },
    follow,
    resetKey: positionKey,
    playBoardSound,
  });
  const lastExplorationMove = exploration.lastMove;
  const hasExplorationMoves = exploration.moves.length > 0;
  const exploredFen = exploration.fen;
  const judged = !lastExplorationMove?.isCalculating;
  const exploredFrom = lastExplorationMove?.fenBefore ?? "";
  useEffect(() => setExplored(exploredFen ? { fen: exploredFen, from: exploredFrom, judged } : null), [exploredFen, exploredFrom, judged, setExplored]);
  // A variation opened from the explored position takes the place of the explored move's continuation.
  useEffect(() => { if (lineFen !== null) setExplorationPly(null); }, [lineFen]);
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
  // The continuation is read like a variation: badge of the move shown, arrow of the next one.
  const previewFens = useMemo(() => explorationReplay?.fens.slice(1) ?? null, [explorationReplay]);
  const previewEvaluation = useLineEvaluation({ lineFens: previewPly !== null ? previewFens : null, ply: previewPly ?? 0, depth, enabled: previewPly !== null });
  const previewMove = previewPly !== null ? lineMoveVerdict({ pv: explorationLine!.pv, ply: previewPly, rootFen: explorationAfterFen!, rootEval: computedLine ?? undefined, lineFens: previewFens, evaluation: previewEvaluation }) : null;
  const previewArrow = previewPly !== null ? nextLineArrow(explorationLine!.pv, previewPly, explorationAfterFen!.split(" ")[1] === "b" ? "b" : "w") : null;
  /** At the end of the explored move's continuation: carries it on with `more` and shows the first of these moves. */
  const extendExploration = (more: string[]) => {
    if (!explorationLine || !explorationAfterFen || !explorationReplay || !more.length) return;
    setExtended({ at: explorationAfterFen, pv: [...explorationLine.pv.slice(0, explorationReplay.moves.length), ...more] });
    setExplorationPly(explorationReplay.moves.length + 1);
  };
  return { exploration, explorationPly, setExplorationPly, branchOrigin, explorationLine, explorationReplay, previewPly, previewFen, previewMove, previewArrow, extendExploration };
}
