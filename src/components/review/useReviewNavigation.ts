import { useEffect, useLayoutEffect, useRef } from "react";
import type { MutableRefObject } from "react";
import type { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { useBackToClose } from "../../hooks/useBackToClose";
import { isTypingTarget } from "../../lib/keyboard";
import { clampReviewPly } from "../../lib/route";
import type { BranchOrigin } from "./useReviewExploration";

/**
 * Navigation of the Review: ‹ › (buttons, keyboard arrows) advance in the game, in the open Stockfish variation,
 * in the free exploration or in the explored move's continuation; long press and space bar.
 */
export function useReviewNavigation({ candidates, gameLines, exploration, explorationPly, setExplorationPly, explorationReplayLength, continueLine, branchOrigin, shownLine, inVariation, lineFen, index, moveCount, firstPly, goTo, toggleGuess }: {
  candidates: ReturnType<typeof useCandidateLines>;
  /** The game position's variations, those a move played in one of them returns to. */
  gameLines: ReturnType<typeof useCandidateLines>;
  exploration: ReturnType<typeof useBoardExploration>;
  explorationPly: number | null;
  setExplorationPly: (ply: number | null) => void;
  explorationReplayLength: number;
  /** › with nothing left to show: carries on with the engine's best move, once computed (not on a held press or key). */
  continueLine: () => void;
  branchOrigin: MutableRefObject<BranchOrigin | null>;
  shownLine: ReturnType<typeof useCandidateLines>["selectedLine"] | null;
  inVariation: boolean;
  lineFen: string | null;
  index: number;
  moveCount: number;
  firstPly: number;
  goTo: (ply: number) => void;
  /** Space bar: toggles “Masquer les coups”. */
  toggleGuess: () => void;
}) {
  const origin = branchOrigin.current;
  const backToLine = !shownLine && explorationPly === null && origin !== null && origin.fen === gameLines.fen && exploration.moves.length === origin.ply + 1;
  // A variation of the explored position: at its start, ‹ closes it and the exploration goes on.
  const onExploredLine = shownLine !== null && exploration.moves.length > 0;
  const backBlocked = shownLine ? candidates.ply <= 0 && !onExploredLine : explorationPly === null && exploration.moves.length === 1 && !backToLine;
  const swipeTo = useRef<(step: number, held?: boolean) => void>(() => {});
  const stepGame = useRef<(step: number) => void>(() => {});
  const leaveVariation = () => {
    if (shownLine) candidates.exitLine();
    if (!shownLine || exploration.moves.length > 0) exploration.reset();
  };
  // Phone back: same as Backspace, it returns to the game before leaving the page.
  useBackToClose(leaveVariation, inVariation);
  useLayoutEffect(() => {
    const line = shownLine;
    const lineTarget = (step: number) => Math.max(0, Math.min(line?.pv.length ?? 0, candidates.ply + step));
    // Going back at the start of a variation (or undoing the last move of an exploration) resumes the game where it was;
    // in exploration, › replays the undone moves and, with nothing to replay, does nothing (we stay in the variation).
    const undoesExploration = !line && exploration.moves.length > 0;
    stepGame.current = (step) => {
      const target = clampReviewPly(index + step, moveCount);
      if (target !== index) goTo(target);
    };
    // `held`: button kept pressed, which does not leave the variation (the game's next move would be stepped back one move).
    swipeTo.current = (step, held = false) => {
      // Explored move's continuation open: it is browsed half-move by half-move; going back at the first move closes it (explored position).
      if (explorationPly !== null) {
        if (step > 0 && explorationPly < explorationReplayLength) setExplorationPly(explorationPly + 1);
        else if (step > 0) { if (!held) continueLine(); }
        else if (explorationPly > 1) setExplorationPly(explorationPly - 1);
        else if (!held) setExplorationPly(null);
      } else if (line && candidates.selected !== null) {
        if (lineTarget(step) !== candidates.ply) candidates.showLine(candidates.selected, lineTarget(step));
        else if (step > 0 && !held) continueLine();
        else if (step < 0 && onExploredLine && !held) candidates.exitLine();
      } else if (undoesExploration) {
        if (step < 0 && backToLine && origin) { exploration.reset(); gameLines.showLine(origin.line, origin.ply); }
        else if (step > 0) { if (exploration.canRedo) exploration.redo(); else if (!held) continueLine(); }
        else if (exploration.moves.length > 1) exploration.undo();
      } else stepGame.current(step);
    };
  });

  useEffect(() => {
    const handleReviewNavigation = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (isTypingTarget(event)) return;
      // Space bar: “Masquer les coups” (on a button or a link, it keeps its click role; the button is inactive during a variation).
      if (event.key === " ") {
        if (event.repeat || lineFen !== null || (event.target instanceof HTMLElement && event.target.closest("button, a, summary, [role='button']")) || document.querySelector("[role='dialog'], [role='alertdialog']")) return;
        event.preventDefault();
        toggleGuess();
        return;
      }
      // Backspace: “Reprise”, we leave the variation (open or played on the board) and return to the game.
      if ((event.key === "Backspace" || (event.key === "Escape" && !document.querySelector("[role='dialog'], [role='alertdialog']"))) && inVariation) {
        event.preventDefault();
        leaveVariation();
        return;
      }
      if (candidates.selected !== null) return; // the arrows then drive the variation (CandidateExplorer)
      if (explorationPly !== null) {
        if (event.key === "ArrowLeft") { event.preventDefault(); swipeTo.current(-1); }
        else if (event.key === "ArrowRight") { event.preventDefault(); swipeTo.current(1, event.repeat); }
        return;
      }
      if (event.key === "ArrowLeft" && exploration.moves.length > 0) {
        event.preventDefault();
        swipeTo.current(-1); // same as ‹: the first move is undone only with “Retour à la partie”
      } else if (event.key === "ArrowLeft" && index > firstPly) {
        event.preventDefault();
        goTo(index - 1);
      } else if (event.key === "ArrowRight" && exploration.moves.length > 0) {
        event.preventDefault();
        swipeTo.current(1, event.repeat);
      } else if (event.key === "ArrowRight" && index < moveCount) {
        event.preventDefault();
        goTo(index + 1);
      }
    };
    window.addEventListener("keydown", handleReviewNavigation);
    return () => window.removeEventListener("keydown", handleReviewNavigation);
  });
  return { swipeTo, backBlocked, leaveVariation };
}
