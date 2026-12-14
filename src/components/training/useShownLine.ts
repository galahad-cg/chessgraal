import { useRef } from "react";
import { followLine } from "../../lib/shownLine";

/**
 * Positions played before the one on the board, for “Explore” on the screens that only keep the current position.
 * `lead` is what led to the start (the game's moves, then the start itself); `branch` is the line being read, ending on `fen`,
 * needed when the board jumps several half-moves ahead in it.
 */
export function useShownLine(lead: readonly string[], fen: string, branch?: readonly string[]): string[] {
  const kept = useRef<{ start: string; line: string[] }>({ start: "", line: [] });
  const start = lead.join("\n");
  if (kept.current.start !== start) kept.current = { start, line: [...lead] };
  let line: string[] | null;
  if (branch && branch[branch.length - 1] === fen) {
    const head = followLine(kept.current.line, branch[0]);
    line = head && [...head, ...branch.slice(1)];
  } else line = followLine(kept.current.line, fen);
  if (line) kept.current.line = line;
  return line ? line.slice(0, -1) : [];
}
