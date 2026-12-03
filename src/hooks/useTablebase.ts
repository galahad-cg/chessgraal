import { useEffect, useState } from "react";
import { fetchTablebase, inTablebase, type TablebaseResult } from "../lib/tablebase";

/** Tablebase answer for `fen` (null until it has arrived, outside the tables, offline or if `fen` is null). */
export function useTablebase(fen: string | null): TablebaseResult | null {
  const [state, setState] = useState<{ fen: string; result: TablebaseResult | null } | null>(null);
  useEffect(() => {
    if (!fen || !inTablebase(fen)) return;
    let alive = true;
    fetchTablebase(fen)
      .then((result) => { if (alive) setState({ fen, result }); })
      .catch(() => { /* offline: only the Stockfish analysis remains */ });
    return () => { alive = false; };
  }, [fen]);
  return fen && state?.fen === fen ? state.result : null;
}
