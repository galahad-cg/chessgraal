import type { Chess, Color, Square } from "chess.js";
import { apply, fileOf, rankOf } from "./pawnEndings";

/**
 * Bishop against knight endgame (kings, pawns, a bishop on one side, a knight on the other, nothing else): two landmarks read from the
 * position and the move, without an engine. The bishop is hampered by its own pawns placed on its colour, and it prefers open play.
 */

/** 0 or 1: the colour of the square (the squares of the same bishop all have the same one). */
const colourOf = (square: string) => (fileOf(square) + rankOf(square)) % 2;

function bishopVsKnight(chess: Chess): { bishopSide: Color; bishop: Square } | null {
  const pieces = chess.board().flat().filter((square): square is NonNullable<typeof square> => Boolean(square));
  if (pieces.some(({ type }) => !["p", "k", "b", "n"].includes(type))) return null;
  const bishops = pieces.filter(({ type }) => type === "b");
  const knights = pieces.filter(({ type }) => type === "n");
  if (bishops.length !== 1 || knights.length !== 1 || bishops[0].color === knights[0].color) return null;
  return { bishopSide: bishops[0].color, bishop: bishops[0].square };
}

/**
 * This pawn move advances by one square a pawn placed on the bishop's colour, while at least three pawns (and more than half)
 * of the bishop's side are on that colour: the pawn changes colour and the bishop gets air back.
 */
export function freesBishop(fen: string, uci: string): boolean {
  const played = apply(fen, uci);
  if (!played || played.piece.type !== "p" || uci.length > 4) return false;
  const setup = bishopVsKnight(played.before);
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  if (!setup || setup.bishopSide !== played.piece.color || from[0] !== to[0] || Math.abs(rankOf(to) - rankOf(from)) !== 1) return false;
  const own = played.before.board().flat().filter((square) => square?.type === "p" && square.color === played.piece.color);
  const bishopColour = colourOf(setup.bishop);
  const onBishopColour = own.filter((pawn) => colourOf(pawn!.square) === bishopColour).length;
  return colourOf(from) === bishopColour && onBishopColour >= 3 && onBishopColour * 2 > own.length;
}

/**
 * The bishop's side opens the game with a pawn capture, with pawns still on both sides (files a to d and e to h): there, the
 * bishop sees far while the knight advances square by square.
 */
export function opensForBishop(fen: string, uci: string): boolean {
  const played = apply(fen, uci);
  if (!played || played.piece.type !== "p" || uci[0] === uci[2]) return false;
  const setup = bishopVsKnight(played.before);
  if (!setup || setup.bishopSide !== played.piece.color) return false;
  const pawns = played.after.board().flat().filter((square) => square?.type === "p");
  return pawns.some((pawn) => fileOf(pawn!.square) <= 3) && pawns.some((pawn) => fileOf(pawn!.square) >= 4);
}
