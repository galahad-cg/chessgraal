import { startTransition, useEffect, useMemo, useState } from "react";
import { openingName, loadOpeningTable, matchOpening, type OpeningMatch, type OpeningTable } from "./openings";

/** The table of openings, null while it loads. */
export function useOpeningTable(): OpeningTable | null {
  const [table, setTable] = useState<OpeningTable | null>(null);
  useEffect(() => {
    let cancelled = false;
    // Transition: hundreds of game cards read their opening when the table arrives, the page must keep responding meanwhile.
    loadOpeningTable().then((loaded) => startTransition(() => { if (!cancelled) setTable(loaded); })).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  return table;
}

/** French name of the opening recognised in line `fens` up to position `index`; null if none (or table not yet loaded). */
export function usePositionOpening(fens: string[], index: number): string | null {
  const table = useOpeningTable();
  return useMemo(() => {
    const match = table ? matchOpening(fens.slice(0, index + 1), table) : null;
    return match ? openingName(match.name) : null;
  }, [table, fens, index]);
}

/** Last half-move of line `fens` (first position included) that is opening theory; 0 if none (or table not yet loaded). */
export function useTheoryPlies(fens: string[]): number {
  const table = useOpeningTable();
  return useMemo(() => (table ? matchOpening(fens.slice(1), table)?.lastTheoryPly ?? 0 : 0), [table, fens]);
}

/** Recognised opening of an analysed game; null while the table is not loaded or if no position is known. */
export function useOpeningMatch(moves: { fenAfter: string }[]): OpeningMatch | null {
  const [opening, setOpening] = useState<OpeningMatch | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadOpeningTable()
      .then((table) => !cancelled && setOpening(matchOpening(moves.map((move) => move.fenAfter), table)))
      .catch(() => !cancelled && setOpening(null));
    return () => {
      cancelled = true;
    };
  }, [moves]);
  return opening;
}
