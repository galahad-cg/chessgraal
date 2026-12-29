/** What a puzzle's solution really shows, whatever its Lichess tag, shared by add-lengths.mjs and puzzleThemes.test.ts. */
import { Chess } from "chess.js";
import { solutionThemes } from "../lib/hints";
import { captureGain, opponentTurnFen } from "../lib/hints/question";
import { checksOnBareKing } from "../lib/hints/solution";
import type { TacticThemeId } from "../lib/tacticThemes";

/** A mate, worth more than any material. */
const MATE = 100;
/** A threat to a single pawn is not what a move is played for. */
const SERIOUS = 2;

/** The most the side to move could win at once: a mate, a safe queen, or a capture (in points). */
function bestStrike(chess: Chess): number {
  return chess.moves({ verbose: true }).reduce((most, move) => {
    if (move.san.endsWith("#")) return MATE;
    if (move.promotion === "q" && !new Chess(move.after).moves({ verbose: true }).some((reply) => reply.to === move.to)) return Math.max(most, 8);
    return move.captured ? Math.max(most, captureGain(chess, move)) : most;
  }, 0);
}

/** The move answers a check without capturing, or is a quiet move after which the opponent can no longer carry out what they threatened. */
export function isDefensiveMove(fen: string, uci: string): boolean {
  try {
    const before = new Chess(fen);
    const after = new Chess(fen);
    const move = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (move.captured || move.promotion) return false;
    if (before.isCheck()) return true;
    if (after.isCheck()) return false;
    return bestStrike(new Chess(opponentTurnFen(fen))) >= SERIOUS && bestStrike(after) < SERIOUS;
  } catch {
    return false;
  }
}

/** Pieces other than kings and pawns, both sides together, from which a position is no longer an endgame. */
const ENDGAME_PIECES = 4;

/**
 * Theme of a puzzle that Lichess tags “defensiveMove”. Their rule only asks that the last move be quiet: many of these puzzles
 * defend nothing. Kept when the first move really defends; otherwise the tactic the solution shows (`detected`), the endgame,
 * or null: nothing true to say of it, the puzzle is left out.
 */
export function defensivePuzzleTheme(fen: string, uci: string, detected: TacticThemeId[]): TacticThemeId | null {
  const pieces = fen.split(" ")[0].replace(/[^nbrq]/gi, "").length;
  return pieces > 0 && isDefensiveMove(fen, uci) ? "defense" : trueTheme(pieces, detected);
}

/** Theme of a puzzle that Lichess tags “exposedKing”: kept when the solution opens with checks in a row, and not in a bare endgame. */
function exposedPuzzleTheme(fen: string, solution: string[], detected: TacticThemeId[]): TacticThemeId | null {
  const [board, turn] = fen.split(" ");
  const pieces = board.replace(/[^nbrq]/gi, "").length;
  const strong = pieces > 2 || board.includes(turn === "w" ? "Q" : "q");
  return strong && checksOnBareKing(fen, solution) >= 2 ? "exposed-king" : trueTheme(pieces, detected);
}

/** What can be said of a puzzle whose Lichess tag does not hold. */
function trueTheme(pieces: number, detected: TacticThemeId[]): TacticThemeId | null {
  // A mate theme would promise a mate that these solutions only threaten.
  const known = detected.filter((id) => !["mate", "back-rank", "smothered"].includes(id));
  const tactic = known.find((id) => id !== "hanging" && id !== "promotion");
  // Lichess has no overload theme: too few puzzles would carry it to make a session.
  if (tactic) return tactic === "overload" ? "deflection" : tactic;
  if (pieces <= ENDGAME_PIECES) return "endgame";
  return known[0] ?? null;
}

export type Row = [string, string, string, number, TacticThemeId];

/** Position the player sees, and the solution. */
export function start([, fen, moves]: Row) {
  const [setup, ...solution] = moves.split(" ");
  const chess = new Chess(fen);
  const move = chess.move({ from: setup.slice(0, 2), to: setup.slice(2, 4), promotion: setup[4] });
  return { fen: chess.fen(), solution, taken: move.captured ? move.to : null };
}

export function themeOf(row: Row): TacticThemeId | null {
  const { fen, solution, taken } = start(row);
  const detected = solutionThemes(fen, solution[0], solution, taken);
  return row[4] === "defense" ? defensivePuzzleTheme(fen, solution[0], detected) : exposedPuzzleTheme(fen, solution, detected);
}

/** The theme Lichess gives shows in the solution: on a long one, their tag may only hold for a side line. An overloaded defender is one of their deflections. */
export function showsTheme(row: Row): boolean {
  const { fen, solution, taken } = start(row);
  const detected = solutionThemes(fen, solution[0], solution, taken);
  return detected.includes(row[4]) || (row[4] === "deflection" && detected.includes("overload"));
}
