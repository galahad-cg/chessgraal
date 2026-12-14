import { useMemo, useState } from "react";

/**
 * Positions to add to the history when a move leaves an open variation: the root, then every position of the variation
 * up to the displayed one, so that the moves followed in it stay in the line played (and can be stepped back through).
 * `lineFens[i]` is the position after i + 1 half-moves; `ply` is the displayed half-move (0 = the root).
 */
export function positionsBeforeLeaving(root: string, lineFens: readonly string[] | null | undefined, ply: number): string[] {
  if (!lineFens || ply <= 0) return [root];
  return [root, ...lineFens.slice(0, Math.min(ply, lineFens.length))];
}

/** History of the moves played in exploration: past positions, undone moves that “Suivant” can replay, full line and jump to one of its elements. */
export function usePositionHistory({ fen, playing, exitLine, setText, initial = [], initialRedo = { at: "", fens: [] } }: {
  fen: string | null;
  playing: boolean;
  exitLine: () => void;
  setText: (fen: string) => void;
  /** Moves already played when the view opens. */
  initial?: string[];
  initialRedo?: { at: string; fens: string[] };
}) {
  const [history, setHistory] = useState<string[]>(initial);
  // Undone moves that “Suivant” can replay; valid only as long as the position stays the one where we stopped.
  const [redoState, setRedo] = useState<{ at: string; fens: string[] }>(initialRedo);
  // Line played in exploration: past positions, current position, then undone moves still replayable.
  const redo = fen !== null && redoState.at === fen ? redoState.fens : [];
  const moveLine = useMemo(() => (playing && fen ? [...history, fen, ...redo] : []), [playing, history, fen, redo]);
  const jumpTo = (index: number) => {
    if (index < 0 || index >= moveLine.length) return;
    exitLine();
    setHistory(moveLine.slice(0, index));
    setRedo({ at: moveLine[index], fens: moveLine.slice(index + 1) });
    setText(moveLine[index]);
  };
  return { history, setHistory, redoState, setRedo, redo, moveLine, jumpTo };
}
