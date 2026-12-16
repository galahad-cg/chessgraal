import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { acquireEngine, type EngineLease } from "../lib/enginePool";
import { cacheEvaluation, getCachedEvaluation } from "../lib/evaluationCache";
import { asLineFromBefore } from "../lib/engineScore";
import { applyUci } from "../lib/exerciseSequence";
import { evaluateMoveClassification, type ExplorationMove } from "../lib/exploration";
import { soundKindForMove, type BoardSoundKind } from "../lib/boardSound";
import type { CapturedPiecesByColor } from "../lib/captured";
import type { EngineEval, MoveClass } from "../lib/types";
import type { PromotionPiece } from "../lib/promotion";
import { useMoveInput } from "./useMoveInput";

/** Capped depth: each explored move is evaluated on the fly. */
const MAX_EXPLORATION_DEPTH = 14;

export type ExplorationBadge = { square: string; classification?: MoveClass; isCalculating?: boolean; san: string };

type Options = {
  /** Position of the game from which we explore. */
  baseFen: string;
  /** Pieces captured in the game up to `baseFen`. */
  baseCaptured: CapturedPiecesByColor;
  depth: number;
  /** Read-only board. */
  disabled: boolean;
  /**
   * Stockfish variation displayed: a move played on the board starts from it. Its moves become the start of the exploration
   * (`moves`, without verdict) and `captured` gives the pieces taken before the first of them. With `append`, the variation
   * starts from the explored position: its moves follow those already played.
   */
  branch?: { fen: string; moves: () => ExplorationMove[]; captured: CapturedPiecesByColor; append?: boolean } | null;
  /**
   * Best line already displayed (arrows) for the position `fen`: a move played from this position is judged against it,
   * so that the “best move” verdict agrees with the darkest arrow (two searches may rank nearly equal moves differently).
   */
  reference?: { fen: string; line: EngineEval } | null;
  /** A first move the caller takes as its own (the game's next move): no exploration starts with it. */
  follow?: (uci: string) => boolean;
  /** Called when a move played in a variation has turned it into an exploration. */
  onBranch?: () => void;
  /** Changes at each new displayed position: the exploration is then abandoned. */
  resetKey: unknown;
  playBoardSound: (kind: BoardSoundKind) => void;
};

const copyCaptured = (captured: CapturedPiecesByColor): CapturedPiecesByColor => ({ w: [...captured.w], b: [...captured.b] });

/** Pieces taken once `moves` are played from a position where `base` were already taken. */
export function capturedAfter(base: CapturedPiecesByColor, moves: Pick<ExplorationMove, "fenBefore" | "to" | "color">[]): CapturedPiecesByColor {
  const next = copyCaptured(base);
  for (const move of moves) {
    try {
      const target = new Chess(move.fenBefore).get(move.to as never);
      if (target && target.type !== "k") next[move.color].push(target.type);
    } catch {
      /* unreadable position: the capture is ignored */
    }
  }
  return next;
}

/** Free exploration on the Review board: moves played from the game, evaluated by Stockfish. */
export function useBoardExploration({ baseFen, baseCaptured, depth, disabled, branch = null, reference = null, follow, onBranch, resetKey, playBoardSound }: Options) {
  const referenceRef = useRef(reference);
  referenceRef.current = reference;
  const [fen, setFen] = useState<string | null>(null);
  const [moves, setMoves] = useState<ExplorationMove[]>([]);
  const [captured, setCaptured] = useState<CapturedPiecesByColor | null>(null);
  /** Undone moves (the last undone last): › replays them, as long as no other move is played. */
  const [undone, setUndone] = useState<ExplorationMove[]>([]);
  /** Pieces taken before the first move when the exploration started from a variation (otherwise those of the game). */
  const [seedCaptured, setSeedCaptured] = useState<CapturedPiecesByColor | null>(null);
  const engineRef = useRef<EngineLease | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const lastMove = moves[moves.length - 1] ?? null;
  const branching = branch && (branch.append || moves.length === 0) ? branch : null;
  const currentFen = branching?.fen ?? fen ?? baseFen;
  const captureBase = seedCaptured ?? baseCaptured;

  function stopEngine() {
    engineRef.current?.release();
    engineRef.current = null;
  }

  useEffect(() => stopEngine, []);

  useEffect(() => {
    stopEngine();
    setFen(null);
    setCaptured(null);
    setMoves([]);
    setUndone([]);
    setSeedCaptured(null);
  }, [resetKey]);

  // Verdict badge on the arrival square of each explored move whose piece is still in place.
  const badges = useMemo<ExplorationBadge[]>(() => {
    if (!fen || !moves.length) return [];
    try {
      const chess = new Chess(fen);
      const seenSquares = new Set<string>();
      const result: ExplorationBadge[] = [];
      for (const move of [...moves].reverse()) {
        if (seenSquares.has(move.to)) continue;
        seenSquares.add(move.to);
        // Move taken from a variation: no verdict to display.
        if (!move.classification && !move.isCalculating) continue;
        if (chess.get(move.to as never)) {
          result.push({ square: move.to, classification: move.classification, isCalculating: move.isCalculating, san: move.san });
        }
      }
      return result;
    } catch {
      return [];
    }
  }, [fen, moves]);

  function reset() {
    stopEngine();
    setFen(null);
    setCaptured(null);
    setMoves([]);
    setUndone([]);
    setSeedCaptured(null);
  }

  function undo() {
    if (moves.length <= 1) {
      reset();
      return;
    }
    const nextMoves = moves.slice(0, -1);
    setUndone((previous) => [...previous, moves[moves.length - 1]]);
    setMoves(nextMoves);
    setFen(nextMoves[nextMoves.length - 1].fenAfter);

    const nextCaptured = copyCaptured(captureBase);
    for (const move of nextMoves) {
      try {
        const targetPiece = new Chess(move.fenBefore).get(move.to as never);
        if (targetPiece && targetPiece.type !== "k") nextCaptured[move.color].push(targetPiece.type);
      } catch {
        /* unreadable position: the capture is ignored */
      }
    }
    setCaptured(nextCaptured);
  }

  /** Replays the last undone move (› arrow of an explored variation). */
  function redo() {
    const move = undone[undone.length - 1];
    if (!move) return;
    setUndone(undone.slice(0, -1));
    setFen(move.fenAfter);
    setMoves((previous) => [...previous, move]);
    setCaptured((previous) => {
      const next = copyCaptured(previous ?? captureBase);
      try {
        const targetPiece = new Chess(move.fenBefore).get(move.to as never);
        if (targetPiece && targetPiece.type !== "k") next[move.color].push(targetPiece.type);
      } catch {
        /* unreadable position: the capture is ignored */
      }
      return next;
    });
    // Undone before the end of the calculation, the verdict could not be placed on this move: we relaunch it.
    if (move.isCalculating) analyzeMove(move.uci, move.fenBefore, move.fenAfter);
  }

  /** `fresh` empties the transposition table; the position after a move keeps it: it shares most of the previous one's tree. */
  async function evaluate(position: string, effectiveDepth: number, fresh = true): Promise<EngineEval> {
    const cached = getCachedEvaluation(position, effectiveDepth);
    if (cached) return cached;
    engineRef.current ??= acquireEngine();
    const evaluation = await engineRef.current.evaluate(position, effectiveDepth, undefined, fresh);
    cacheEvaluation(position, effectiveDepth, evaluation);
    return evaluation;
  }

  /**
   * The best line displayed (move of the darkest arrow), but with a score computed at the depth of the move played:
   * the two scores of a verdict are then compared at equal depth. When the move played is that best move, the position
   * after is the same: the calculation is already cached.
   */
  async function referenceAtDepth(line: EngineEval, fenBefore: string, effectiveDepth: number): Promise<EngineEval> {
    const bestUci = line.pv[0];
    const chess = new Chess(fenBefore);
    if (!applyUci(chess, bestUci)) return line;
    const afterBest = await evaluate(chess.fen(), effectiveDepth, false);
    return { ...asLineFromBefore(afterBest), depth: afterBest.depth, pv: [bestUci, ...afterBest.pv] };
  }

  function analyzeMove(moveUci: string, fenBefore: string, fenAfter: string) {
    const isThisMove = (move: ExplorationMove) => move.uci === moveUci && move.fenBefore === fenBefore;
    // The arrows shown when the move is played: those shown later belong to the position it leads to.
    const shownBest = referenceRef.current;
    queueRef.current = queueRef.current.then(async () => {
      try {
        const effectiveDepth = Math.min(depth, MAX_EXPLORATION_DEPTH);
        const evalBefore = shownBest && shownBest.fen === fenBefore && shownBest.line.pv.length > 0
          ? await referenceAtDepth(shownBest.line, fenBefore, effectiveDepth)
          : await evaluate(fenBefore, effectiveDepth);
        const evalAfter = await evaluate(fenAfter, effectiveDepth, false);
        const verdict = evaluateMoveClassification(evalBefore, evalAfter, moveUci, fenBefore);
        setMoves((previous) =>
          previous.map((move) =>
            isThisMove(move)
              ? {
                  ...move,
                  evalBefore,
                  evalAfter,
                  classification: verdict.classification,
                  bestUci: verdict.bestUci,
                  bestSan: verdict.bestSan,
                  cpLoss: verdict.cpLoss,
                  expectedLoss: verdict.expectedLoss,
                  isCalculating: false,
                }
              : move,
          ),
        );
      } catch (err) {
        console.warn("Erreur calcul Stockfish exploration:", err);
        setMoves((previous) => previous.map((move) => (isThisMove(move) ? { ...move, isCalculating: false } : move)));
      }
    });
  }

  /** Plays a legal move entered on the board (promotion piece already chosen). */
  function play(from: string, to: string, promotion?: PromotionPiece): boolean {
    try {
      const chess = new Chess(currentFen);
      const move = chess.move({ from, to, promotion: promotion ?? "q" });
      if (!move) return false;
      const seed = branching ? branching.moves() : [];

      const fenAfter = chess.fen();
      const uci = `${move.from}${move.to}${move.promotion ?? ""}`;
      if (!branching && !moves.length && follow?.(uci)) return true;
      setFen(fenAfter);
      setUndone([]);
      setMoves((previous) => [
        ...previous,
        ...seed,
        { uci, san: move.san, from: move.from, to: move.to, color: move.color, fenBefore: currentFen, fenAfter, isCalculating: true },
      ]);
      if (branching && !branching.append) setSeedCaptured(branching.captured);
      setCaptured((previous) => {
        const before = previous ?? captureBase;
        const next = copyCaptured(branching ? capturedAfter(branching.append ? before : branching.captured, seed) : before);
        if (move.captured && move.captured !== "k") next[move.color].push(move.captured);
        return next;
      });
      if (branching) onBranch?.();
      playBoardSound(soundKindForMove(move.san, Boolean(move.captured)));
      analyzeMove(uci, currentFen, fenAfter);
      return true;
    } catch {
      return false;
    }
  }

  const input = useMoveInput({ fen: currentFen, enabled: !disabled, onMove: play });

  return {
    fen,
    moves,
    lastMove,
    captured,
    badges,
    undo,
    redo,
    canRedo: undone.length > 0,
    reset,
    ...input,
  };
}
