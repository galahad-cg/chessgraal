import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useMoveInput } from "../../hooks/useMoveInput";
import { isTypingTarget } from "../../lib/keyboard";
import { recordThreatAnswer } from "../../lib/threatReading";
import { L } from "../../lib/hints/core";
import type { LineStep } from "../../lib/hints";
import type { MoveClass } from "../../lib/types";
import { withPunishment } from "./exerciseConstants";
import type { Tentative, WrongAttempt } from "./exerciseTypes";
import type { useLinePunishments } from "./useLinePunishments";

/**
 * Reading of the recommended line (after “Solution”, a success or a refused move that loses material):
 * one half-move at a time, commented by the coach, with the ‹ › or ← / → arrows; Backspace (or Escape) leaves it.
 * `lineIndex`: index of the displayed half-move (-1 = starting position), null = no reading.
 * Before each opponent move, the first time, Galahad asks “que joue-t-il ici ?”: the player plays it on the board,
 * or advances further to see it (`predicting` = index of the move to guess).
 */
export function useSolutionLine({ lineSteps, askGuess = true, known = [], lineStartFen, lineIndex, setLineIndex, fen, tentative, message, wrong, finished, showSolution, verdict, punishments, touch, setFen, setTentative, setMessage, clearAnnotations, playSound }: {
  lineSteps: LineStep[] | null | undefined;
  /** False (free exercise): the line is browsed without “que joue-t-il ici ?”. */
  askGuess?: boolean;
  /** Opponent moves already revealed elsewhere (blind calculation), per position reached: not asked again. */
  known?: string[];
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
  const [predicting, setPredicting] = useState<number | null>(null);
  // Opponent moves already asked (per position reached): going back does not ask the question again.
  const askedRef = useRef(new Set<string>());
  const predictInput = useMoveInput({
    fen,
    enabled: predicting !== null,
    onMove: (from, to, promotion) => {
      const step = predicting === null ? undefined : lineSteps?.[predicting];
      if (!step || predicting === null) return false;
      const correct = step.uci.slice(0, 4) === `${from}${to}` && (step.uci.length === 4 || step.uci[4] === promotion);
      recordThreatAnswer("predict", correct);
      showLineStep(predicting, correct);
      return true;
    },
  });

  // Success with the best move: the first move of the line is the one the player has just played, the reading starts after.
  const lineFloor = finished && !showSolution && verdict === "best" ? 0 : -1;
  /** Displays a half-move of the line (lineFloor = starting position) and has the coach comment on it. */
  function showLineStep(index: number, guess?: boolean) {
    if (!lineSteps) return;
    // No keyboard under a finger: only the ‹ › are mentioned, without a place (under the board on a phone, beside it on a tablet).
    const advanceHint = touch ? L("Avance avec les flèches ‹ ›", "Step forward with the ‹ › arrows") : L("Avance avec la flèche droite de ton clavier (ou les ‹ › sous le plateau)", "Step forward with the right arrow on your keyboard (or the ‹ › under the board)");
    const target = Math.max(lineFloor, Math.min(lineSteps.length - 1, index));
    if (lineIndex === null) lineHomeRef.current = { fen, tentative, message };
    const guessed = predicting;
    if (guessed !== null) setPredicting(null);
    if (target === lineIndex && guessed === null) return;
    // One step forward to an opponent move not yet asked: Galahad has it guessed before showing it.
    // The first reply of a refutation line has already been the subject of “Que répond l’adversaire ?”.
    const ahead = lineSteps[target];
    if (askGuess && guessed === null && lineIndex !== null && target === lineIndex + 1 && ahead && !ahead.own && !(wrong?.refutation && target === 0) && !askedRef.current.has(ahead.fen) && !known.includes(ahead.fen)) {
      // The instruction (play your move on the board, or advance) is given only at the first question.
      const first = askedRef.current.size === 0;
      askedRef.current.add(ahead.fen);
      setPredicting(target);
      clearAnnotations();
      setMessage(first
        ? L(`À ton avis, que joue-t-il ici ? Joue son coup sur le plateau, ou ${touch ? "avance avec ›" : "avance (→ ou ›)"} pour le voir.`, `What do you think they play here? Play their move on the board, or ${touch ? "step forward with ›" : "step forward (→ or ›)"} to see it.`)
        : L("À ton avis, que joue-t-il ici ?", "What do you think they play here?"));
      return;
    }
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
    const said = withPunishment(step, punishments[step.fen]?.text);
    // Guessed move: the verdict comes right after the first line, which stays the step's title (the move played).
    const verdictLine = guess === undefined ? null : guess ? null : L("Non, il a joué celui-ci.", "No, they played this one.");
    const [head, ...rest] = said.split("\n");
    setMessage(verdictLine ? [head, verdictLine, ...rest].join("\n") : said);
    playSound(step.san, step.captured);
  }

  /** Leaves the line and restores the board and the message from before. */
  function exitLine() {
    const home = lineHomeRef.current;
    lineHomeRef.current = null;
    setLineIndex(null);
    setPredicting(null);
    if (!home) return;
    setFen(home.fen);
    setTentative(home.tentative);
    setMessage(home.message);
  }

  // No more line to browse (retry, new exercise): the navigation is forgotten.
  useEffect(() => {
    if (lineSteps) return;
    setLineIndex(null);
    setPredicting(null);
    lineHomeRef.current = null;
    askedRef.current.clear();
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
  return { lineFloor, showLineStep, exitLine, predicting, predictInput };
}
