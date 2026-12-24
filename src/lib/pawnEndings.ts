import { Chess, type Color, type Square } from "chess.js";
import { passedPawns } from "./hints/line";

/**
 * Two landmarks of king and pawn endgames: the opposition and the rule of the square. They are read from the position before
 * the move and the move itself, without an engine; `coachAdvice` (the move played) and `endgamePrinciples` (the best move) use them.
 */

export const fileOf = (square: string) => square.charCodeAt(0) - 97;
export const rankOf = (square: string) => Number(square[1]);
const distance = (a: string, b: string) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));

/** Only kings and pawns, with at least one pawn. */
export const isPawnEnding = (chess: Chess) => {
  const pieces = chess.board().flat().filter((square): square is NonNullable<typeof square> => Boolean(square));
  return pieces.every(({ type }) => type === "p" || type === "k") && pieces.some(({ type }) => type === "p");
};

export const kingOf = (chess: Chess, color: Color): Square | null =>
  chess.board().flat().find((square) => square?.type === "k" && square.color === color)?.square ?? null;

/** Plays `uci` from `fen`: the position before, the one after and the piece moved, or null if the move is illegal. */
export function apply(fen: string, uci: string) {
  try {
    const before = new Chess(fen);
    const piece = before.get(uci.slice(0, 2) as Square);
    if (!piece || piece.color !== before.turn()) return null;
    const after = new Chess(fen);
    return after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }) ? { before, after, piece } : null;
  } catch {
    return null;
  }
}

/** Direct opposition: the two kings on the same file or the same rank, a single square between them. */
const facing = (chess: Chess) => {
  const white = kingOf(chess, "w");
  const black = kingOf(chess, "b");
  if (!white || !black) return false;
  const files = Math.abs(fileOf(white) - fileOf(black));
  const ranks = Math.abs(rankOf(white) - rankOf(black));
  return (files === 0 && ranks === 2) || (ranks === 0 && files === 2);
};

/** This king move takes the opposition: after it, it is the other king's turn to move, facing its own. Pawn endgame only. */
export function takesOpposition(fen: string, uci: string): boolean {
  const played = apply(fen, uci);
  return Boolean(played && played.piece.type === "k" && isPawnEnding(played.before) && facing(played.after));
}

/** Moves the pawn has left to promote; a pawn still on the 2nd rank counts as on the 3rd (it can advance two squares). */
const stepsToPromote = (pawn: Square, color: Color) => 8 - Math.max(color === "w" ? rankOf(pawn) : 9 - rankOf(pawn), 3);
const promotionSquare = (pawn: Square, color: Color) => `${pawn[0]}${color === "w" ? 8 : 1}` as Square;

/** No piece between the pawn and its promotion square (promotion square included). */
function pathClear(chess: Chess, pawn: Square, color: Color) {
  const step = color === "w" ? 1 : -1;
  for (let rank = rankOf(pawn) + step; rank >= 1 && rank <= 8; rank += step) if (chess.get(`${pawn[0]}${rank}` as Square)) return false;
  return true;
}

/**
 * Does the lone king catch the pawn? It must be within the pawn's square: at the distance from the promotion square that the pawn
 * takes moves to reach. When it is the king's turn to move, it gains a tempo and the square widens by one square.
 */
const catches = (king: Square, pawn: Square, color: Color, kingToMove: boolean) =>
  distance(king, promotionSquare(pawn, color)) <= stepsToPromote(pawn, color) + (kingToMove ? 1 : 0);

/** The passed pawn of `color` that the opposing king can no longer catch, in a pawn endgame; null otherwise. */
export function outrunPawn(chess: Chess, color: Color): Square | null {
  const enemy: Color = color === "w" ? "b" : "w";
  const king = kingOf(chess, enemy);
  if (!king || !isPawnEnding(chess)) return null;
  return passedPawns(chess.fen(), color).find((pawn) => pathClear(chess, pawn, color) && !catches(king, pawn, color, chess.turn() === enemy)) ?? null;
}

export type SquareRule = { kind: "outrun" | "enter"; pawn: Square };

/**
 * Rule of the square, applied by this move in a pawn endgame: either it pushes a passed pawn that the opposing king no longer catches
 * (“outrun”, `pawn` is the arrival square), or its king enters the square of an opposing passed pawn (“enter”).
 */
export function squareRule(fen: string, uci: string): SquareRule | null {
  const played = apply(fen, uci);
  if (!played || !isPawnEnding(played.before)) return null;
  const mover = played.piece.color;
  const enemy: Color = mover === "w" ? "b" : "w";
  const to = uci.slice(2, 4) as Square;
  const from = uci.slice(0, 2) as Square;
  const afterFen = played.after.fen();
  if (played.piece.type === "p") {
    const enemyKing = kingOf(played.after, enemy);
    const outrun = enemyKing && passedPawns(afterFen, mover).includes(to) && pathClear(played.after, to, mover) && !catches(enemyKing, to, mover, true);
    return outrun ? { kind: "outrun", pawn: to } : null;
  }
  if (played.piece.type !== "k") return null;
  const pawn = passedPawns(afterFen, enemy).find((candidate) => pathClear(played.after, candidate, enemy) && !catches(from, candidate, enemy, false) && catches(to, candidate, enemy, false));
  return pawn ? { kind: "enter", pawn } : null;
}
