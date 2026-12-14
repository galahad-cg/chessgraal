import { useEffect, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { isTypingTarget } from "../../lib/keyboard";
import { L } from "../../lib/hints/core";
import type { LineStep } from "../../lib/hints";
import type { MoveClass } from "../../lib/types";
import { withPunishment } from "./exerciseConstants";
import type { Tentative, WrongAttempt } from "./exerciseTypes";
import type { useLinePunishments } from "./useLinePunishments";

/**
 * Reading of the recommended line (after “Solution”, a success or a refused move that loses material):
 * one half-move at a time, commented by the coach (who asks nothing: each step forward shows the next move), with the ‹ › or ← / → arrows; Backspace (or Escape) leaves it.
 * `lineIndex`: index of the displayed half-move (-1 = starting position), null = no reading.
 */
export function useSolutionLine({ lineSteps, lineStartFen, lineIndex, setLineIndex, fen, tentative, message, wrong, finished, showSolution, verdict, punishments, touch, setFen, setTentative, setMessage, clearAnnotations, playSound }: {
  lineSteps: LineStep[] | null | undefined;
  lineStartFen: string;
  lineIndex: number | null;
  setLineIndex: Dispatch<SetStateAction<number | null>>;
  fen: string;
  tentative: Tentative | null;
  message: string;
  wrong: WrongAttempt | null;
  finished: boolean;
  showSolution: boolean;
  verdict: MoveClass | null;
  punishments: ReturnType<typeof useLinePunishments>;
  touch: boolean;
  setFen: (fen: string) => void;
  setTentative: (tentative: Tentative | null) => void;
  setMessage: (message: string) => void;
  clearAnnotations: () => void;
  playSound: (san: string, captured?: boolean) => void;
}) {
  // What was displayed before entering the line, to restore it when leaving.
  const lineHomeRef = useRef<{ fen: string; tentative: Tentative | null; message: string } | null>(null);
  // Success with the best move: the first move of the line is the one the player has just played, the reading starts after.
  const lineFloor = finished && !showSolution && verdict === "best" ? 0 : -1;
  /** Displays a half-move of the line (lineFloor = starting position) and has the coach comment on it. */
  function showLineStep(index: number) {
    if (!lineSteps) return;
    // No keyboard under a finger: only the ‹ › are mentioned, without a place (under the board on a phone, beside it on a tablet).
    const advanceHint = touch ? L("Avance avec les flèches ‹ ›", "Step forward with the ‹ › arrows") : L("Avance avec la flèche droite de ton clavier (ou les ‹ › sous le plateau)", "Step forward with the right arrow on your keyboard (or the ‹ › under the board)");
    const target = Math.max(lineFloor, Math.min(lineSteps.length - 1, index));
    if (lineIndex === null) lineHomeRef.current = { fen, tentative, message };
    if (target === lineIndex) return;
    setLineIndex(target);
    clearAnnotations();
    if (target <= lineFloor) {
      const start = lineSteps[lineFloor];
      setFen(start ? start.fen : lineStartFen);
      setTentative(start ? { uci: start.uci, capture: null } : wrong?.refutation ? lineHomeRef.current?.tentative ?? null : null);
      setMessage(wrong?.refutation ? L(`Voici ce que le moteur prévoit après ton coup. ${advanceHint} pour voir ${wrong.refutation.mate ? "comment le mat arrive" : "d'où vient la perte de matériel"}.`, `Here is what the engine expects after your move. ${advanceHint} to see ${wrong.refutation.mate ? "how the mate arrives" : "where the loss of material comes from"}.`) : start ? L(`Tu as joué ${start.san}. ${advanceHint} pour voir la suite de la ligne recommandée.`, `You played ${start.san}. ${advanceHint} to see the rest of the recommended line.`) : L(`Ligne recommandée : voici la position de départ. ${advanceHint} pour la suivre coup par coup.`, `Recommended line: here is the starting position. ${advanceHint} to follow it move by move.`));

      return;
    }
    const step = lineSteps[target];
    setFen(step.fen);
    setTentative({ uci: step.uci, capture: null });
    setMessage(withPunishment(step, punishments[step.fen]?.text));
    playSound(step.san, step.captured);
  }

  /** Leaves the line and restores the board and the message from before. */
  function exitLine() {
    const home = lineHomeRef.current;
    lineHomeRef.current = null;
    setLineIndex(null);
    if (!home) return;
    setFen(home.fen);
    setTentative(home.tentative);
    setMessage(home.message);
  }

  // No more line to browse (retry, new exercise): the navigation is forgotten.
  useEffect(() => {
    if (lineSteps) return;
    setLineIndex(null);
    lineHomeRef.current = null;
  }, [lineSteps]);

  // ← / → browse the line, Backspace (or Escape) leaves it.
  useEffect(() => {
    if (!lineSteps) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTypingTarget(event)) return;
      if ((event.key === "Backspace" || event.key === "Escape") && lineIndex !== null) { event.preventDefault(); exitLine(); return; }
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      if (event.key === "ArrowLeft") { if (lineIndex !== null) showLineStep(lineIndex - 1); } else showLineStep(lineIndex === null ? lineFloor + 1 : lineIndex + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return { lineFloor, showLineStep, exitLine };
}
