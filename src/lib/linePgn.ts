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

/** What was pasted in “Paste a line”: a PGN (its main line, as successive positions), a FEN (a position, not a line) or nothing usable. */
export type PastedLine = { kind: "line"; fens: string[] } | { kind: "fen" } | { kind: "invalid" };

export function parsePastedLine(raw: string): PastedLine {
  const text = raw.trim();
  if (!text) return { kind: "invalid" };
  try { new Chess(text); return { kind: "fen" }; } catch { /* not a FEN: maybe a PGN */ }
  try {
    const chess = new Chess();
    chess.loadPgn(text);
    const moves = chess.history({ verbose: true });
    if (moves.length === 0) return { kind: "invalid" };
    return { kind: "line", fens: [moves[0].before, ...moves.map((move) => move.after)] };
  } catch {
    return { kind: "invalid" };
  }
}
