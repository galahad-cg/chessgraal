import { Chess } from "chess.js";
import { fenPositionKey } from "./openings";

/**
 * PGN of a line given as successive positions: the moves that link them (an impossible jump, as after an edit, cuts the line).
 * A line that does not start from the standard position carries its FEN in the headers. Empty when there is no position.
 */
export function linePgn(fens: readonly string[]): string {
  if (fens.length === 0) return "";
  try {
    const chess = new Chess(fens[0]);
    for (let i = 1; i < fens.length; i += 1) {
      const target = fenPositionKey(fens[i]);
      const move = chess.moves({ verbose: true }).find((candidate) => fenPositionKey(candidate.after) === target);
      if (!move) break;
      chess.move(move.san);
    }
    // chess.js writes the seven empty tags: only the FEN headers of a line that starts elsewhere are worth pasting.
    return chess.pgn().replace(/^\[(Event|Site|Round|White|Black|Date|Result) "[^"]*"\]\r?\n/gm, "").trim();
  } catch {
    return "";
  }
}
