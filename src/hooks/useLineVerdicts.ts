import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { acquireEngine, type EngineLease } from "../lib/enginePool";
import { getCachedEvaluation } from "../lib/evaluationCache";
import { evaluateMoveClassification } from "../lib/exploration";
import { lineMoves } from "../lib/lineMoves";
import { moveKey } from "../lib/positionSession";
import type { EngineEval, MoveClass } from "../lib/types";

/** Beyond this, a move costs about a second and the badges of a long line minutes. */
const MAX_DEPTH = 15;
/** Stepping quickly through the line starts nothing. */
const START_DELAY_MS = 400;

type Params = {
  fens: string[];
  /** Half-move shown: its neighbours are judged first. */
  index: number;
  verdicts: Record<string, MoveClass>;
  setVerdicts: Dispatch<SetStateAction<Record<string, MoveClass>>>;
  /** Move that Galahad is judging himself, deeper. */
  skip: string | null;
  depth: number;
  enabled: boolean;
};

/** Judges in the background, one at a time, the moves of the line that have no verdict yet. */
export function useLineVerdicts({ fens, index, verdicts, setVerdicts, skip, depth, enabled }: Params): void {
  const known = useRef(verdicts);
  known.current = verdicts;
  /** A position is the end of one move and the start of the next: evaluated once. In memory only, so as not to push deeper analyses out of the shared cache. */
  const evaluations = useRef(new Map<string, EngineEval>());
  const line = fens.join("|");
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let engine: EngineLease | null = null;
    const target = Math.min(depth, MAX_DEPTH);
    const timer = window.setTimeout(async () => {
      const pending = lineMoves(line.split("|"))
        .map((move, i) => ({ ...move, key: moveKey(move.before, move.fen), distance: Math.abs(i + 1 - index) }))
        .filter((move) => !known.current[move.key] && move.key !== skip)
        .sort((a, b) => a.distance - b.distance);
      if (pending.length === 0) return;
      const lease = acquireEngine();
      engine = lease;
      const evaluate = async (fen: string) => {
        const key = `${fen}|${target}`;
        const found = evaluations.current.get(key) ?? getCachedEvaluation(fen, target);
        if (found) return found;
        const evaluation = await lease.evaluate(fen, target, undefined, true);
        evaluations.current.set(key, evaluation);
        return evaluation;
      };
      try {
        for (const move of pending) {
          const before = await evaluate(move.before);
          const after = await evaluate(move.fen);
          if (cancelled) return;
          const verdict = evaluateMoveClassification(before, after, move.uci, move.before).classification;
          setVerdicts((current) => (current[move.key] ? current : { ...current, [move.key]: verdict }));
        }
      } catch {
        // The remaining moves stay without a badge until the line is looked at again.
      } finally {
        lease.release();
      }
    }, START_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      engine?.release();
    };
  }, [line, index, skip, depth, enabled, setVerdicts]);
}
