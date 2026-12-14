import { useEffect, useState } from "react";
import { acquireEngine } from "../lib/enginePool";
import type { EngineEval } from "../lib/types";
import { CANDIDATE_BUDGET_MS, rememberCandidateLines } from "./useCandidateLines";

const NO_LINES: EngineEval[] = [];

/**
 * Engine's best lines (up to `count`, best first) from a position, or [] while they are computed / when there is none.
 * Used at the end of an open variation, where nothing follows in it: the arrows then show how to carry on.
 */
export function useLineEndMoves(fen: string | null, depth: number, count: number): EngineEval[] {
  const [result, setResult] = useState<{ key: string; lines: EngineEval[] }>({ key: "", lines: NO_LINES });
  const key = `${fen}|${depth}|${count}`;
  useEffect(() => {
    if (!fen || count < 1) return;
    let cancelled = false;
    const engine = acquireEngine();
    engine.evaluateMultiPV(fen, depth, count, CANDIDATE_BUDGET_MS)
      .then((found) => {
        if (cancelled) return;
        const lines = found.filter((line) => line.pv.length > 0);
        // Kept for the next step: these are the variations of that position if the game carries on from it.
        rememberCandidateLines(fen, depth, count, lines);
        setResult({ key, lines: lines.slice(0, count) });
      })
      .catch(() => { /* no arrow: the end of the line stays as it is */ })
      .finally(() => engine.release());
    return () => { cancelled = true; engine.release(); };
  }, [fen, depth, count, key]);
  return fen && result.key === key ? result.lines : NO_LINES;
}
