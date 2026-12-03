import { useEffect, useMemo, useState } from "react";
import { openingName, loadOpeningTable, matchOpening, type OpeningMatch, type OpeningTable } from "./openings";

/** French name of the opening recognised in line `fens` up to position `index`; null if none (or table not yet loaded). */
export function usePositionOpening(fens: string[], index: number): string | null {
  const [table, setTable] = useState<OpeningTable | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadOpeningTable().then((loaded) => !cancelled && setTable(loaded)).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  return useMemo(() => {
    const match = table ? matchOpening(fens.slice(0, index + 1), table) : null;
    return match ? openingName(match.name) : null;
  }, [table, fens, index]);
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
