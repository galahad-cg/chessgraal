import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { DrillStage } from "./DrillStage";
import { Chess } from "chess.js";
import { Flag, RotateCcw } from "lucide-react";
import AccessibleChessboard from "../board/AccessibleChessboard";
import CoachSays from "./CoachSays";
import PromotionPicker from "../board/PromotionPicker";
import { VerdictBadge } from "../review/BoardOverlays";
import { useSettings } from "../../hooks/useSettings";
import { useBoardSound } from "../../hooks/useBoardSound";
import { useMoveInput } from "../../hooks/useMoveInput";
import { useSquareAnnotations } from "../../hooks/useSquareAnnotations";
import { BASE_BOARD_OPTIONS, boardIsMeasurable, canDragSideToMove } from "../../lib/boardTheme";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import { soundKindForMove } from "../../lib/boardSound";
import { matedKingSquare } from "../../lib/exerciseSequence";
import { L } from "../../lib/hints/core";
import { checkSquareStyles, interactionSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles } from "../../lib/lastMove";
import { puzzleToMove, type Puzzle } from "../../lib/puzzles";
import { saveTimedRun, timedSequence, timedVerdict, TIMED_DURATION_MS, TIMED_MAX_ERRORS, type TimedState } from "../../lib/puzzleModes";
import type { ReviewMove } from "../../lib/types";
import { withPieceReturn } from "../../lib/pieceReturn";
import { SessionHeading } from "./SessionHeading";
import { ExploreButton } from "./ExploreButton";
import { useShownLine } from "./useShownLine";
import { recordPractice } from "./trainingSessions";

/** `step`: expected solution move; `locked`: opponent's reply or move to the next problem in progress. */
type Run = {
  queue: Puzzle[];
  index: number;
  move: ReviewMove;
  fen: string;
  lastUci: string;
  step: number;
  locked: boolean;
  score: number;
  errors: number;
  deadline: number;
  flash: "ok" | "bad" | null;
  end: { reason: "time" | "errors" | "quit" | "empty"; record: TimedState; previousBest: number } | null;
};

/** Lets the move played be seen before the opponent's reply, then before the next problem (longer after a mistake, to see the solution). */
const REPLY_DELAY_MS = 260;
const NEXT_DELAY_MS = 380;
const WRONG_DELAY_MS = 900;
const wrongStyle = (from: string, to: string): Record<string, CSSProperties> => ({ [from]: { backgroundColor: "rgba(220,38,38,.35)" }, [to]: { backgroundColor: "rgba(220,38,38,.5)" } });

function playUci(fen: string, uci: string): { fen: string; san: string } | null {
  try {
    const chess = new Chess(fen);
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { fen: chess.fen(), san: move.san };
  } catch {
    return null;
  }
}

/** First playable problem of the queue from `index` (an unreadable problem is skipped). */
function loadAt(queue: Puzzle[], index: number): { index: number; move: ReviewMove } | null {
  for (let at = index; at < queue.length; at += 1) {
    const move = puzzleToMove(queue[at]);
    if (move) return { index: at, move };
  }
  return null;
}

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * Time trial: 3 minutes to solve as many problems as possible, from the simplest to the hardest; the game stops
 * at the third mistake. The board is the tab's (`stage`), as for the traps. The rating is not touched.
 */
export default function TimedPuzzles({ puzzles, rating, best, stage, onBack, onExit }: {
  puzzles: Puzzle[];
  rating: number;
  best: number;
  stage: HTMLElement | null;
  onBack?: (back: { label: string; go: () => void } | null) => void;
  onExit: () => void;
}) {
  const settings = useSettings();
  const pieces = useMemo(() => boardPiecesForTheme(settings.pieceTheme), [settings.pieceTheme]);
  const { annotatedSquares, toggleSquareAnnotation, clearAnnotations } = useSquareAnnotations();
  const { playBoardSound } = useBoardSound(true, 1.0);
  const [run, setRun] = useState<Run | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [wrong, setWrong] = useState<{ from: string; to: string } | null>(null);
  const timers = useRef<number[]>([]);
  // The timers reread the current game here: no recording or sound inside a state-update function.
  const runRef = useRef(run);
  runRef.current = run;
  const later = (delay: number, action: (current: Run) => void) => {
    timers.current.push(window.setTimeout(() => { const current = runRef.current; if (current && !current.end) action(current); }, delay));
  };
  const clearTimers = () => { timers.current.forEach((id) => window.clearTimeout(id)); timers.current = []; };
  useEffect(() => clearTimers, []);

  function begin() {
    clearTimers();
    setWrong(null);
    const queue = timedSequence(puzzles, rating);
    const first = loadAt(queue, 0);
    const start = Date.now();
    setNow(start);
    if (!first) {
      setRun(null);
      return;
    }
    setRun({ queue, ...first, fen: first.move.fenBefore, lastUci: first.move.puzzle!.setupUci, step: 0, locked: false, score: 0, errors: 0, deadline: start + TIMED_DURATION_MS, flash: null, end: null });
  }
  // The game starts as soon as the screen opens (the “Contre la montre” button counts as the start).
  useEffect(begin, []); // eslint-disable-line react-hooks/exhaustive-deps

  function finish(current: Run, reason: "time" | "errors" | "quit" | "empty"): Run {
    clearTimers();
    return { ...current, locked: true, end: { reason, record: saveTimedRun(current.score, current.errors), previousBest: best } };
  }

  // Clock: four refreshes per second are enough for the display; elapsed time ends the game.
  const running = Boolean(run && !run.end);
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [running]);
  useEffect(() => {
    if (run && !run.end && now >= run.deadline) setRun(finish(run, "time"));
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps

  // Phone: the bottom bar's back arrow returns to the problem list.
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  useEffect(() => {
    onBack?.({ label: L("Problèmes", "Puzzles"), go: () => exitRef.current() });
    return () => onBack?.(null);
  }, [onBack]);

  /** Next problem, or end of game when the queue is exhausted. */
  function next(current: Run): Run {
    const following = loadAt(current.queue, current.index + 1);
    setWrong(null);
    if (!following) return finish(current, "empty");
    return { ...current, ...following, fen: following.move.fenBefore, lastUci: following.move.puzzle!.setupUci, step: 0, locked: false, flash: null };
  }

  function play(from: string, to: string, promotion?: string): boolean {
    if (!run || run.locked || run.end) return false;
    const uci = `${from}${to}${promotion ?? ""}`;
    const played = playUci(run.fen, uci);
    if (!played) return false;
    const pv = run.move.pv ?? [];
    const verdict = timedVerdict(run.fen, pv, run.step, uci);
    playBoardSound(soundKindForMove(played.san));
    if (verdict === "wrong") {
      const errors = run.errors + 1;
      const failed: Run = { ...run, errors, locked: true, flash: "bad" };
      // The right move is shown in place of the move played, in red, before moving on to the next.
      const solution = playUci(run.fen, pv[run.step]);
      setWrong({ from, to });
      if (solution) Object.assign(failed, { fen: solution.fen, lastUci: pv[run.step] });
      setRun(failed);
      later(WRONG_DELAY_MS, (current) => setRun(errors >= TIMED_MAX_ERRORS ? finish(current, "errors") : next(current)));
      return true;
    }
    if (verdict === "solved") {
      recordPractice(true);
      setRun({ ...run, fen: played.fen, lastUci: uci, score: run.score + 1, locked: true, flash: "ok" });
      later(NEXT_DELAY_MS, (current) => setRun(next(current)));
      return true;
    }
    setRun({ ...run, fen: played.fen, lastUci: uci, locked: true });
    later(REPLY_DELAY_MS, (current) => {
      const reply = playUci(current.fen, pv[current.step + 1]);
      if (!reply) { setRun(next(current)); return; }
      playBoardSound(soundKindForMove(reply.san));
      setRun({ ...current, fen: reply.fen, lastUci: pv[current.step + 1], step: current.step + 2, locked: false });
    });
    return true;
  }

  const fen = run?.fen ?? "8/8/8/8/8/8/8/8 w - - 0 1";
  const userTurn = Boolean(run && !run.locked && !run.end);
  const past = useShownLine([run?.move.fenBefore ?? fen], fen);
  const input = useMoveInput({ fen, enabled: userTurn, onMove: play });
  const orientation = run?.move.color === "b" ? "black" : "white";
  const matedKing = useMemo(() => matedKingSquare(fen), [fen]);

  let squareStyles = mergeSquareStyles(lastMoveSquareStyles(run ? lastMoveFromFen(fen, run.lastUci) : null), checkSquareStyles(fen));
  if (wrong) squareStyles = mergeSquareStyles(squareStyles, wrongStyle(wrong.from, wrong.to));
  squareStyles = mergeSquareStyles(squareStyles, interactionSquareStyles(annotatedSquares, input.selectedSquare, input.legalTargets, input.captureTargets));

  const board = (
    <>
      <AccessibleChessboard
        options={{
          ...BASE_BOARD_OPTIONS, id: "puzzle",
          pieces,
          position: fen,
          boardOrientation: orientation,
allowDragging: userTurn,
          canDragPiece: canDragSideToMove(fen),
          showAnimations: boardIsMeasurable("puzzle"),
          squareStyles,
          onPieceDrag: ({ square }) => { clearAnnotations(); if (square) input.showLegalMoves(square); },
          onPieceDragCancel: input.clearSelection,
          onPieceDrop: withPieceReturn(({ sourceSquare, targetSquare }) => userTurn && targetSquare !== null && input.handleDrop(sourceSquare, targetSquare)),
          onSquareClick: ({ square }) => { clearAnnotations(); if (userTurn) input.handleSquareClick(square); },
          onSquareRightClick: ({ square }) => { input.clearSelection(); toggleSquareAnnotation(square); },
        }}
      />
      {matedKing && <VerdictBadge square={matedKing} orientation={orientation} classification="checkmate" />}
      {input.pendingPromotion && (
        <PromotionPicker square={input.pendingPromotion.to} color={input.pendingPromotion.color} orientation={orientation} pieces={pieces} onSelect={input.choosePromotion} onCancel={input.cancelPromotion} />
      )}
    </>
  );

  // Same frame as a trap or an opening: Galahad and the name above the board, the rest under it.
  const frame = "theme-exercises calc-session trap-session timed-session";
  // Exploration only once the run is over: during it the clock runs, and Stockfish would give the answer.
  const heading = (
    <SessionHeading title={L("Contre la montre", "Puzzle rush")} subtitle={L(`${TIMED_DURATION_MS / 60_000} min · ${TIMED_MAX_ERRORS} erreurs · classement inchangé`, `${TIMED_DURATION_MS / 60_000} min · ${TIMED_MAX_ERRORS} mistakes · rating unchanged`)} action={run?.end ? <ExploreButton fen={fen} orientation={orientation} past={past} /> : undefined} />
  );

  if (!run) {
    return (
      <div className="theme-exercises calc-session">
        {heading}
        <div className="training-empty"><p>{L("Aucun problème disponible.", "No puzzle available.")}</p></div>
      </div>
    );
  }

  if (run.end) {
    const { reason, record, previousBest } = run.end;
    const isRecord = run.score > previousBest && run.score > 0;
    const why = reason === "time" ? L("Temps écoulé.", "Time is up.") : reason === "errors" ? L(`${TIMED_MAX_ERRORS} erreurs : partie terminée.`, `${TIMED_MAX_ERRORS} mistakes: run over.`) : reason === "empty" ? L("Plus de problème dans la banque.", "No more puzzles in the bank.") : L("Partie abandonnée.", "Run abandoned.");
    return (
      <div className={frame}>
        <DrillStage stage={stage} board={board} fen={fen} orientation={orientation} />
        {heading}
        <CoachSays
          text={`${why} ${L(`${run.score} problème(s) résolu(s).`, `${run.score} puzzle(s) solved.`)}${isRecord ? L(" Nouveau record !", " New record!") : ""}`}
          tone={isRecord ? "success" : "neutral"}
          mood={isRecord ? "happy" : "neutral"}
        />
        <div className="training-progress-metrics">
          <article><span>{L("Score", "Score")}</span><strong>{run.score}</strong></article>
          <article><span>{L("Record", "Best")}</span><strong>{record.best}</strong></article>
          <article><span>{L("Erreurs", "Mistakes")}</span><strong>{run.errors}</strong></article>
        </div>
        <div className="calc-choices">
          <button type="button" className="primary-button" onClick={begin}><RotateCcw size={16} aria-hidden="true" />{L("Rejouer", "Play again")}</button>
        </div>
      </div>
    );
  }

  const left = run.deadline - now;
  const side = run.move.color === "w" ? L("Les Blancs", "White") : L("Les Noirs", "Black");
  return (
    <div className={frame}>
      <DrillStage stage={stage} board={board} fen={fen} orientation={orientation} />
      {heading}
      {/* Not read aloud: the next problem arrives before the voice would finish. */}
      <CoachSays
        text={run.flash === "bad" ? L("Raté : voici le bon coup.", "Missed: here is the right move.") : run.flash === "ok" ? L("Bien joué !", "Well played!") : L(`${side} jouent et gagnent.`, `${side} to play and win.`)}
        speech=""
        tone={run.flash === "bad" ? "danger" : run.flash === "ok" ? "success" : "neutral"}
        mood={run.flash === "bad" ? "doubtful" : run.flash === "ok" ? "happy" : "hint"}
      />
      <div className="training-progress-metrics">
        <article><span>{L("Temps", "Time")}</span><strong className={left <= 20_000 ? "timed-clock is-short" : "timed-clock"}>{clock(left)}</strong></article>
        <article><span>{L("Résolus", "Solved")}</span><strong>{run.score}</strong></article>
        <article><span>{L("Erreurs", "Mistakes")}</span><strong>{run.errors} / {TIMED_MAX_ERRORS}</strong></article>
        <article><span>{L("Record", "Best")}</span><strong>{best}</strong></article>
      </div>
      <button type="button" className="tertiary-button" onClick={() => setRun(finish(run, "quit"))}><Flag size={16} aria-hidden="true" />{L("Abandonner", "Give up")}</button>
    </div>
  );
}
