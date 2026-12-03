import { useEffect, useLayoutEffect, useRef } from "react";
import type { MutableRefObject } from "react";
import type { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { isTypingTarget } from "../../lib/keyboard";
import { clampReviewPly } from "../../lib/route";
import { useSlotSwipe } from "../../lib/slotSwipe";
import type { BranchOrigin } from "./useReviewExploration";

/**
 * Navigation of the Review: ‹ › (buttons, keyboard arrows) advance in the game, in the open Stockfish variation,
 * in the free exploration or in the explored move's continuation; swipe on Galahad's slot, long press and space bar.
 */
export function useReviewNavigation({ slotPages, inspectorTab, setInspectorTab, candidates, exploration, explorationPly, setExplorationPly, explorationReplayLength, branchOrigin, shownLine, inVariation, lineFen, index, moveCount, firstPly, goTo, toggleGuess, onGesture }: {
  slotPages: boolean;
  inspectorTab: string;
  setInspectorTab: (tab: "coup" | "variantes") => void;
  candidates: ReturnType<typeof useCandidateLines>;
  exploration: ReturnType<typeof useBoardExploration>;
  explorationPly: number | null;
  setExplorationPly: (ply: number | null) => void;
  explorationReplayLength: number;
  branchOrigin: MutableRefObject<BranchOrigin | null>;
  shownLine: ReturnType<typeof useCandidateLines>["selectedLine"] | null;
  inVariation: boolean;
  lineFen: string | null;
  index: number;
  moveCount: number;
  firstPly: number;
  goTo: (ply: number) => void;
  /** Space bar: toggles « Masquer les coups ». */
  toggleGuess: () => void;
  /** A swipe on the board or on Galahad's slot has just taken place. */
  onGesture?: () => void;
}) {
  const origin = branchOrigin.current;
  const backToLine = !shownLine && explorationPly === null && origin !== null && origin.fen === candidates.fen && exploration.moves.length === origin.ply + 1;
  const backBlocked = shownLine ? candidates.ply <= 0 : explorationPly === null && exploration.moves.length === 1 && !backToLine;
  const swipeTo = useRef<(step: number, held?: boolean) => void>(() => {});
  const stepGame = useRef<(step: number) => void>(() => {});
  // Mobile: a horizontal swipe on Galahad's slot alternates it with the variations (two pages side by side).
  const showSlotPage = (second: boolean) => setInspectorTab(second ? "variantes" : "coup");
  const slotHandlers = useSlotSwipe({ enabled: slotPages, second: inspectorTab === "variantes", onChange: (second) => { showSlotPage(second); onGesture?.(); } });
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
        if (step > 0) setExplorationPly(Math.min(explorationReplayLength, explorationPly + 1));
        else if (explorationPly > 1) setExplorationPly(explorationPly - 1);
        else if (!held) setExplorationPly(null);
      } else if (line && candidates.selected !== null) {
        if (lineTarget(step) !== candidates.ply) candidates.showLine(candidates.selected, lineTarget(step));
      } else if (undoesExploration) {
        if (step < 0 && backToLine && origin) { exploration.reset(); candidates.showLine(origin.line, origin.ply); }
        else if (step > 0) exploration.redo();
        else if (exploration.moves.length > 1) exploration.undo();
      } else stepGame.current(step);
    };
  });

  useEffect(() => {
    const handleReviewNavigation = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (isTypingTarget(event)) return;
      // Space bar: « Masquer les coups » (on a button or a link, it keeps its click role; the button is inactive during a variation).
      if (event.key === " ") {
        if (event.repeat || lineFen !== null || (event.target instanceof HTMLElement && event.target.closest("button, a, summary, [role='button']")) || document.querySelector("[role='dialog'], [role='alertdialog']")) return;
        event.preventDefault();
        toggleGuess();
        return;
      }
      // Backspace: « Reprise », we leave the variation (open or played on the board) and return to the game.
      if ((event.key === "Backspace" || (event.key === "Escape" && !document.querySelector("[role='dialog'], [role='alertdialog']"))) && inVariation) {
        event.preventDefault();
        if (shownLine) candidates.exitLine(); else exploration.reset();
        return;
      }
      if (candidates.selected !== null) return; // the arrows then drive the variation (CandidateExplorer)
      if (explorationPly !== null) {
        if (event.key === "ArrowLeft") { event.preventDefault(); swipeTo.current(-1); }
        else if (event.key === "ArrowRight") { event.preventDefault(); swipeTo.current(1); }
        return;
      }
      if (event.key === "ArrowLeft" && exploration.moves.length > 0) {
        event.preventDefault();
        if (exploration.moves.length > 1) exploration.undo(); // the last move is undone only with « Retour à la partie »
      } else if (event.key === "ArrowLeft" && index > firstPly) {
        event.preventDefault();
        goTo(index - 1);
      } else if (event.key === "ArrowRight" && exploration.moves.length > 0) {
        event.preventDefault();
        exploration.redo();
      } else if (event.key === "ArrowRight" && index < moveCount) {
        event.preventDefault();
        goTo(index + 1);
      }
    };
    window.addEventListener("keydown", handleReviewNavigation);
    return () => window.removeEventListener("keydown", handleReviewNavigation);
  });
  return { swipeTo, backBlocked, slotHandlers, showSlotPage };
}
