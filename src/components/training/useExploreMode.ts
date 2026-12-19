import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import type { CapturedPieceType } from "../../lib/captured";
import { acquireEngine, type EngineLease } from "../../lib/enginePool";
import { evaluateMoveClassification } from "../../lib/exploration";
import { isTypingTarget } from "../../lib/keyboard";
import { applyUci } from "../../lib/exerciseSequence";
import { lineReplyExplanation, opponentMoveCost, solutionExplanation } from "../../lib/hints";
import type { MoveClass } from "../../lib/types";
import { L } from "../../lib/hints/core";
import { ENGINE_REPLY_MIN_MS, EXERCISE_DEPTH, opponentSeat, sideToMoveLine } from "./exerciseConstants";
import { uciForMove } from "./exerciseHelpers";
import type { Tentative } from "./exerciseTypes";

type Entry = { fen: string; tentative: Tentative | null; message?: string };

/** What the game mode borrows from the exercise: the displayed board, the coach message, the “engine is thinking” lock. */
type Host = {
  fen: string;
  /** The player's colour in the exercise. */
  color: "w" | "b";
  checking: boolean;
  setFen: (fen: string) => void;
  setTentative: (tentative: Tentative | null) => void;
  setMessage: (message: string) => void;
  setChecking: (checking: boolean) => void;
  clearAnnotations: () => void;
  playSound: (san: string, captured?: boolean) => void;
};

/**
 * “Continuer la partie” mode: after the success, the player continues freely against Stockfish, outside the statistics.
 * Keeps the history of positions (← / → to browse it), the verdict of each of the player's moves and the game's engine.
 */
export function useExploreMode(host: Host) {
  const { fen, color, checking, setFen, setTentative, setMessage, setChecking, clearAnnotations, playSound } = host;
  const [exploring, setExploring] = useState(false);
  const engineRef = useRef<EngineLease | null>(null);
  const viewRef = useRef(0);
  // History: successive positions (the first is the entry one) and displayed position.
  const lineRef = useRef<Entry[]>([]);
  const [view, setView] = useState(0);
  const [length, setLength] = useState(0);
  // Verdict (badge) of the player's moves, by index in the history.
  const [verdicts, setVerdicts] = useState<Record<number, MoveClass>>({});

  useEffect(() => () => engineRef.current?.release(), []);

  /** Adds a position to the history (discarding the “undone” moves if we were playing from an earlier position). */
  function push(nextFen: string, nextTentative: Tentative | null, message?: string) {
    const line = lineRef.current.slice(0, viewRef.current + 1);
    line.push({ fen: nextFen, tentative: nextTentative, message });
    lineRef.current = line;
    viewRef.current = line.length - 1;
    setView(line.length - 1);
    setLength(line.length);
  }

  function goTo(index: number) {
    const line = lineRef.current;
    if (checking || !line.length) return;
    const target = Math.max(0, Math.min(line.length - 1, index));
    if (target === viewRef.current) return;
    viewRef.current = target;
    setView(target);
    setFen(line[target].fen);
    setTentative(line[target].tentative);
    setMessage(line[target].message ?? (line[target].fen.split(" ")[1] === color ? sideToMoveLine(color) : opponentSeat()));
    clearAnnotations();
  }

  // Read by the held press (lib/press.ts): goTo is taken again at every render (it closes over `checking`), viewRef gives the up-to-date position.
  const stepRef = useRef({ prev: () => {}, next: () => {} });
  stepRef.current = {
    prev: () => goTo(viewRef.current - 1),
    next: () => goTo(viewRef.current + 1),
  };

  // ← / → browse the moves already played.
  useEffect(() => {
    if (!exploring) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTypingTarget(event)) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      goTo(viewRef.current + (event.key === "ArrowLeft" ? -1 : 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /** Enters game mode from the displayed position: Stockfish plays the opposing side. */
  function start(tentative: Tentative | null) {
    lineRef.current = [{ fen, tentative }];
    viewRef.current = 0;
    setVerdicts({});
    setView(0);
    setLength(1);
    setExploring(true);
    void engineReply(new Chess(fen), fen);
  }

  /** Free move after the exercise: we play it, then Stockfish replies. A move played in the opponent's place waits, on the contrary, for the player's reply. */
  async function play(sourceSquare: string, targetSquare: string, promotion?: string): Promise<void> {
    const position = new Chess(fen);
    const own = position.turn() === color;
    let played;
    try {
      played = position.move({ from: sourceSquare, to: targetSquare, promotion: promotion ?? "q" });
    } catch {
      return;
    }
    if (!played) return;
    clearAnnotations();
    setFen(position.fen());
    const playedMark = { uci: uciForMove(played), capture: played.captured && played.captured !== "k" ? (played.captured as CapturedPieceType) : null };
    setTentative(playedMark);
    const ending = position.isCheckmate() ? L(`Échec et mat (${played.san}) !`, `Checkmate (${played.san})!`) : position.isGameOver() ? L("Partie terminée.", "Game over.") : null;
    const said = ending ?? (own ? undefined : L(`Tu joues ${played.san} à sa place. À toi de répondre.`, `You play ${played.san} in their place. Your turn to reply.`));
    const judged = own || ending ? null : { before: fen, san: played.san };
    push(position.fen(), playedMark, said);
    playSound(played.san, Boolean(played.captured));
    if (said) {
      if (own && position.isCheckmate()) setVerdicts((current) => ({ ...current, [viewRef.current]: "best" }));
      setMessage(judged ? L("Voyons ce que ça lui coûte…", "Let’s see what that costs them…") : said);
      if (judged) await judgeOpponentMove(position.fen(), judged.before, judged.san, said);
      return;
    }
    await engineReply(position, fen, solutionExplanation(fen, playedMark.uci, undefined, true) ?? undefined, { uci: playedMark.uci, index: viewRef.current });
  }

  /** Galahad says what the move played in the opponent's place is worth; without an engine, `fallback` is enough. */
  async function judgeOpponentMove(afterFen: string, beforeFen: string, san: string, fallback: string): Promise<void> {
    const entry = lineRef.current[viewRef.current];
    setChecking(true);
    try {
      const engine = (engineRef.current ??= acquireEngine());
      const reference = await engine.evaluate(beforeFen, EXERCISE_DEPTH, undefined, true);
      entry.message = opponentMoveCost(san, reference, await engine.evaluate(afterFen, EXERCISE_DEPTH, undefined, true));
    } catch {
      entry.message = fallback;
    } finally {
      setMessage(entry.message ?? fallback);
      setChecking(false);
    }
  }

  /** Stockfish plays the opposing side from `position`; on failure, `fallbackFen` is restored. */
  async function engineReply(position: Chess, fallbackFen: string, intro?: string, played?: { uci: string; index: number }): Promise<void> {
    setChecking(true);
    setMessage(intro ?? L("L’adversaire réfléchit…", "Your opponent is thinking…"));
    try {
      const engine = (engineRef.current ??= acquireEngine());
      const startedAt = Date.now();
      const result = await engine.evaluate(position.fen(), EXERCISE_DEPTH, undefined, true);
      if (played) {
        const reference = await engine.evaluate(fallbackFen, EXERCISE_DEPTH, undefined, true);
        const { classification } = evaluateMoveClassification(reference, result, played.uci, fallbackFen);
        setVerdicts((current) => ({ ...current, [played.index]: classification }));
      }
      // An instantaneous reply is unpleasant: we leave a short “thinking” time.
      await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, ENGINE_REPLY_MIN_MS - (Date.now() - startedAt))));
      const replyUci = result.pv[0];
      const beforeReply = position.fen();
      const reply = replyUci ? applyUci(position, replyUci) : null;
      if (!reply) throw new Error(L("Pas de réponse du moteur.", "No reply from the engine."));
      setFen(position.fen());
      const replyMark = { uci: uciForMove(reply), capture: reply.captured && reply.captured !== "k" ? (reply.captured as CapturedPieceType) : null };
      setTentative(replyMark);
      const said = `${intro ? `${intro}
` : ""}${L("L’adversaire joue", "Your opponent plays")} ${lineReplyExplanation(beforeReply, replyUci, result.pv)?.replace(/^(?:Réponse : |Reply: )/, "") ?? `${reply.san}.`}`;
      push(position.fen(), replyMark, said);
      playSound(reply.san, Boolean(reply.captured));
      setMessage(said);
    } catch {
      setMessage(L("Le moteur n’a pas répondu. Rejoue ton coup ou reviens à l’exercice.", "The engine did not reply. Play your move again or go back to the exercise."));
      setFen(fallbackFen);
    } finally {
      setChecking(false);
    }
  }

  /** Positions of the game being continued, up to the displayed one. */
  const path = () => lineRef.current.slice(0, viewRef.current + 1).map((entry) => entry.fen);

  return {
    path,
    exploring,
    setExploring,
    view,
    length,
    verdicts,
    stepRef,
    goTo,
    start,
    play,
  };
}
