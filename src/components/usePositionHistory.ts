import { useMemo, useState } from "react";

/** History of the moves played in exploration: past positions, undone moves that « Suivant » can replay, full line and jump to one of its elements. */
export function usePositionHistory({ fen, playing, exitLine, setText }: {
  fen: string | null;
  playing: boolean;
  exitLine: () => void;
  setText: (fen: string) => void;
}) {
  const [history, setHistory] = useState<string[]>([]);
  // Undone moves that « Suivant » can replay; valid only as long as the position stays the one where we stopped.
  const [redoState, setRedo] = useState<{ at: string; fens: string[] }>({ at: "", fens: [] });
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
  return { history, setHistory, setRedo, redo, moveLine, jumpTo };
}
