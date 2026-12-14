import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import { acquireEngine, type EngineLease } from "../lib/enginePool";
import { evaluateMoveClassification } from "../lib/exploration";
import type { EngineEval, MoveClass } from "../lib/types";

const MATED_SCORE = 100000;
/** Half-moves evaluated in advance after the displayed one: evaluating the whole line at full depth costs tens of seconds of processor time. */
const LOOKAHEAD = 3;
/** Depth at most for these positions: the variation runs for only a few half-moves, no need to go to the settings' depth. */
const LINE_DEPTH_MAX = 12;

/** Index i is the position after half-move i + 1; the displayed one and the previous one serve for the verdict, the next ones for navigation. */
const inWindow = (index: number, ply: number) => index >= ply - 2 && index < ply + LOOKAHEAD;

/** Badge of half-move `ply` of a variation: judged against the best line at the start, then against the variation's previous position. */
export function lineMoveVerdict({ pv, ply, rootFen, rootEval, lineFens, evaluation }: {
  pv: readonly string[] | undefined;
  ply: number;
  rootFen: string;
  rootEval: EngineEval | undefined;
  lineFens: string[] | null | undefined;
  evaluation: Pick<ReturnType<typeof useLineEvaluation>, "evaluationOf" | "busy">;
}): { square: string; classification: MoveClass | null; calculating: boolean } | null {
  const uci = ply > 0 ? pv?.[ply - 1] : undefined;
  const fenBefore = ply > 1 ? lineFens?.[ply - 2] : rootFen;
  if (!uci || !fenBefore) return null;
  const fenAfter = lineFens?.[ply - 1];
  const before = ply > 1 ? evaluation.evaluationOf(fenBefore) : rootEval;
  const after = fenAfter ? evaluation.evaluationOf(fenAfter) : undefined;
  return {
    square: uci.slice(2, 4),
    classification: before && after ? evaluateMoveClassification(before, after, uci, fenBefore).classification : null,
    calculating: evaluation.busy && !(before && after),
  };
}

type Options = {
  /** Positions of the variation: index i is the position after half-move i + 1. */
  lineFens: string[] | null;
  /** Displayed half-move (0 = starting position). */
  ply: number;
  depth: number;
  enabled: boolean;
};

/**
 * Score (White's point of view) of the position displayed in a variation. All the variation's positions
 * are evaluated in advance by a single reused engine, starting with those closest to the displayed half-move,
 * with a session cache: browsing a line already computed is instantaneous.
 */
export function useLineEvaluation({ lineFens, ply, depth, enabled }: Options): { score: number | undefined; evaluationOf: (fen: string) => EngineEval | undefined; done: number; total: number; busy: boolean } {
  const [, setVersion] = useState(0);
  // `evaluation` stays empty on a mate position: the engine is not queried there.
  const cacheRef = useRef<Map<string, { white: number; evaluation?: EngineEval }>>(new Map());
  const failedRef = useRef(false);
  const wakeRef = useRef<(() => void) | null>(null);
  const plyRef = useRef(ply);
  plyRef.current = ply;
  const lineDepth = Math.min(depth, LINE_DEPTH_MAX);
  const keyOf = (fen: string) => `${fen}|${lineDepth}`;

  useEffect(() => {
    if (!enabled || !lineFens?.length) return;
    const cache = cacheRef.current;
    failedRef.current = false;
    let cancelled = false;
    let engine: EngineLease | null = null;

    // Uncomputed position closest to the displayed half-move (favouring the forward direction), within the useful window.
    const nextIndex = () => {
      let best = -1;
      let bestDistance = Infinity;
      lineFens.forEach((fen, index) => {
        if (!inWindow(index, plyRef.current) || cache.has(`${fen}|${lineDepth}`)) return;
        const delta = index + 1 - plyRef.current;
        const distance = delta >= 0 ? delta : -delta + 0.5;
        if (distance < bestDistance) { best = index; bestDistance = distance; }
      });
      return best;
    };

    (async () => {
      try {
        while (!cancelled) {
          const index = nextIndex();
          if (index < 0) {
            // Window computed: the engine is returned to the pool until we advance in the variation.
            engine?.release();
            engine = null;
            await new Promise<void>((resolve) => { wakeRef.current = resolve; });
            continue;
          }
          const fen = lineFens[index];
          const whiteToMove = fen.split(" ")[1] !== "b";
          let white: number;
          let evaluation: EngineEval | undefined;
          if (new Chess(fen).isCheckmate()) {
            white = whiteToMove ? -MATED_SCORE : MATED_SCORE;
          } else {
            engine ??= acquireEngine();
            evaluation = await engine.evaluate(fen, lineDepth, undefined, true);
            white = evaluation.scoreCp * (whiteToMove ? 1 : -1);
          }
          if (cancelled) return;
          cache.set(`${fen}|${lineDepth}`, { white, evaluation });
          setVersion((version) => version + 1);
        }
      } catch {
        // The bar keeps its last value if the calculation fails.
        if (!cancelled) { failedRef.current = true; setVersion((version) => version + 1); }
      } finally {
        engine?.release();
      }
    })();

    return () => {
      cancelled = true;
      wakeRef.current?.();
      engine?.release();
    };
  }, [enabled, lineFens, lineDepth]);

  // Advancing in the variation wakes the idle calculation: the window has slid.
  useEffect(() => {
    const wake = wakeRef.current;
    wakeRef.current = null;
    wake?.();
  }, [ply]);

  const current = lineFens && ply > 0 ? lineFens[ply - 1] : undefined;
  const windowFens = enabled && lineFens ? lineFens.filter((_, index) => inWindow(index, ply)) : [];
  const total = windowFens.length;
  const done = windowFens.filter((fen) => cacheRef.current.has(keyOf(fen))).length;
  return {
    score: current ? cacheRef.current.get(keyOf(current))?.white : undefined,
    evaluationOf: (fen) => cacheRef.current.get(keyOf(fen))?.evaluation,
    done,
    total,
    busy: done < total && !failedRef.current,
  };
}
