import { Chess, type Move, type Square } from "chess.js";
import { exchangeResult } from "./deflection";
import { legalMoves } from "./legalMoves";
import { pieceValue } from "./pieceInfo";

/**
 * Trapped piece read from an engine line, after Lichess's puzzle tagger: a later capture of the line takes a piece
 * that, on the opponent's turn just before, stood in a bad spot and had no square to flee to. The line itself
 * proves that no other defence saved it, so only the piece's own escapes are examined.
 */

const value = (type: string) => (type === "k" ? 100 : pieceValue(type));

/** Player moves of the line examined: further on, the engine's line is too far from the position shown. */
const LINE_PLIES = 7;

/** The piece on `square` hangs, or a cheaper piece attacks it. */
function inBadSpot(board: Chess, square: Square): boolean {
  const piece = board.get(square);
  if (!piece) return false;
  const attackers = board.attackers(square, piece.color === "w" ? "b" : "w");
  if (!attackers.length) return false;
  if (!board.attackers(square, piece.color).length) return true;
  return attackers.some((attacker) => value(board.get(attacker)?.type ?? "k") < value(piece.type));
}

/** The piece on `square` shields its own king: it is pinned rather than trapped. */
function pinnedToKing(board: Chess, square: Square): boolean {
  const piece = board.get(square);
  const king = piece && board.findPiece({ type: "k", color: piece.color })[0];
  if (!piece || !king) return false;
  const without = new Chess(board.fen());
  without.remove(square);
  return without.isAttacked(king, piece.color === "w" ? "b" : "w");
}

/** The side to move cannot save the piece on `square` by moving it: every escape leaves it in a bad spot. */
function isTrapped(board: Chess, square: Square): boolean {
  const piece = board.get(square);
  if (board.isCheck() || !piece || piece.color !== board.turn() || piece.type === "p" || piece.type === "k") return false;
  if (pinnedToKing(board, square) || !inBadSpot(board, square)) return false;
  return legalMoves(board).filter((escape) => escape.from === square).every((escape) => {
    if (escape.captured && value(escape.captured) >= value(piece.type)) return false;
    board.move({ from: escape.from, to: escape.to, promotion: escape.promotion });
    const bad = inBadSpot(board, escape.to);
    board.undo();
    return bad;
  });
}

/** Square where the line captures a trapped piece (where it was trapped), or null. The first move does not count: a piece taken at once simply hangs. */
export function lineTrapped(fen: string, line: string[]): Square | null {
  try {
    const chess = new Chess(fen);
    const fens = [chess.fen()];
    const moves: Move[] = [];
    for (const uci of line.slice(0, LINE_PLIES)) {
      moves.push(chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }));
      fens.push(chess.fen());
    }
    for (let ply = 2; ply < moves.length; ply += 2) {
      const capture = moves[ply];
      if (!capture.captured || capture.captured === "p") continue;
      const reply = moves[ply - 1];
      // The piece fled onto the square where it is taken: it was trapped where it stood.
      const square = reply.to === capture.to ? reply.from : capture.to;
      if (!isTrapped(new Chess(fens[ply - 1]), square)) continue;
      const taken = legalMoves(new Chess(fens[ply])).find((option) => option.from === capture.from && option.to === capture.to);
      // Taking it must win material, not start an even exchange.
      if (taken && exchangeResult(new Chess(fens[ply]), taken) > 0) return square;
    }
  } catch {
    // Illegal or unreadable line: no trapped piece claimed.
  }
  return null;
}
