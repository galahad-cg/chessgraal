import { useEffect, useState } from "react";
import { acquireEngine } from "../lib/enginePool";

/**
 * Engine's best first moves (up to `count`, best first) from a position, or [] while they are computed / when there is none.
 * Used at the end of an open variation, where nothing follows in it: the arrows then show how to carry on.
 */
export function useLineEndMoves(fen: string | null, depth: number, count: number): string[] {
  const [result, setResult] = useState<{ key: string; moves: string[] }>({ key: "", moves: [] });
  const key = `${fen}|${depth}|${count}`;
  useEffect(() => {
    if (!fen || count < 1) return;
    let cancelled = false;
    const engine = acquireEngine();
    engine.evaluateMultiPV(fen, depth, count)
      .then((lines) => { if (!cancelled) setResult({ key, moves: lines.flatMap((line) => (line.pv[0] ? [line.pv[0]] : [])).slice(0, count) }); })
      .catch(() => { /* no arrow: the end of the line stays as it is */ })
      .finally(() => engine.release());
    return () => { cancelled = true; engine.release(); };
  }, [fen, depth, count, key]);
  return fen && result.key === key ? result.moves : [];
}
