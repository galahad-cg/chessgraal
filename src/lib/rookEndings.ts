import type { Chess, Color, Square } from "chess.js";
import { apply, fileOf, kingOf, rankOf } from "./pawnEndings";

/**
 * Two classic positions of one-pawn rook endgames: the bridge of the Lucena position (pawn's side) and the
 * Philidor defence (lone king's side). Like `pawnEndings`, everything is read from the position and the move, without an engine.
 */

/** Rank seen from `color`'s side: 1 for its first rank, 8 for the last. */
const relative = (square: string, color: Color) => (color === "w" ? rankOf(square) : 9 - rankOf(square));

/** King, rook and pawn on one side, king and rook on the other, nothing else: the pawn's side and the pawn's square. */
function rookAndPawn(chess: Chess): { pawnSide: Color; pawn: Square } | null {
  const pieces = chess.board().flat().filter((square): square is NonNullable<typeof square> => Boolean(square));
  const of = (type: string) => pieces.filter((piece) => piece.type === type);
  const [pawn] = of("p");
  const rooks = of("r");
  if (pieces.length !== 5 || of("k").length !== 2 || !pawn || of("p").length !== 1 || rooks.length !== 2 || rooks[0].color === rooks[1].color) return null;
  return { pawnSide: pawn.color, pawn: pawn.square };
}

/**
 * This rook move builds the bridge of the Lucena position: the pawn is on the 7th rank (files b to g), its king is in front of
 * it on the promotion square, the opposing king is cut off by at least two files, and the rook goes to the 4th rank.
 */
export function lucenaBridge(fen: string, uci: string): boolean {
  const played = apply(fen, uci);
  if (!played || played.piece.type !== "r") return false;
  const setup = rookAndPawn(played.before);
  if (!setup || setup.pawnSide !== played.piece.color) return false;
  const me = setup.pawnSide;
  const theirs = kingOf(played.before, me === "w" ? "b" : "w");
  const file = fileOf(setup.pawn);
  const lucena = relative(setup.pawn, me) === 7 && file >= 1 && file <= 6
    && kingOf(played.before, me) === `${setup.pawn[0]}${me === "w" ? 8 : 1}`
    && theirs !== null && Math.abs(fileOf(theirs) - file) >= 2;
  return lucena && relative(uci.slice(2, 4), me) === 4 && relative(uci.slice(0, 2), me) !== 4;
}

/**
 * This rook move sets up the Philidor defence: the lone king stays in front of the pawn (promotion square or neighbouring one), its
 * opposing king has not passed the 5th rank, and the rook goes to the 6th rank seen from the attacker (the defender's 3rd rank).
 */
export function philidorDefence(fen: string, uci: string): boolean {
  const played = apply(fen, uci);
  if (!played || played.piece.type !== "r") return false;
  const setup = rookAndPawn(played.after);
  const defender = played.piece.color;
  if (!setup || setup.pawnSide === defender) return false;
  const attacker = setup.pawnSide;
  const defendingKing = kingOf(played.after, defender);
  const attackingKing = kingOf(played.after, attacker);
  const to = uci.slice(2, 4);
  if (!defendingKing || !attackingKing) return false;
  const kingStays = relative(defendingKing, attacker) === 8 && Math.abs(fileOf(defendingKing) - fileOf(setup.pawn)) <= 1;
  const cutOff = relative(attackingKing, attacker) <= 5 && relative(setup.pawn, attacker) <= 5;
  // The rook must not put itself en prise to the opposing king on arrival.
  const safe = Math.max(Math.abs(fileOf(attackingKing) - fileOf(to)), Math.abs(rankOf(attackingKing) - rankOf(to))) > 1;
  return kingStays && cutOff && safe && relative(to, attacker) === 6 && relative(uci.slice(0, 2), attacker) !== 6;
}
