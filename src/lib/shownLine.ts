import { Chess } from "chess.js";
import { fenPositionKey } from "./openings";

/**
 * The line that leads to `fen`, knowing the positions shown before it: stepping back cuts it, one legal move extends it.
 * Null when `fen` cannot be reached from it (an illustration, another exercise).
 */
export function followLine(line: readonly string[], fen: string): string[] | null {
  const known = line.lastIndexOf(fen);
  if (known >= 0) return line.slice(0, known + 1);
  const target = fenPositionKey(fen);
  for (let index = line.length - 1; index >= 0; index -= 1) {
    if (new Chess(line[index]).moves({ verbose: true }).some((move) => fenPositionKey(move.after) === target)) return [...line.slice(0, index + 1), fen];
  }
  return null;
}
