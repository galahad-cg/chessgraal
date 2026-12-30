import { Chess, type PieceSymbol, type Square } from "chess.js";

/** Rows of the board shown on a card: a full board would be too small to read. */
export const CARD_ROWS = 5;

export type CardPiece = { square: Square; piece: `${"w" | "b"}${Uppercase<PieceSymbol>}`; col: number; row: number };
export type CardPosition = {
  pieces: CardPiece[];
  /** Colour of the top left square. */
  topLeftLight: boolean;
  /** Column to keep in sight where the card is too narrow for the eight: the move once solved, the opposing king before. */
  focus: number;
  /** Row to keep in sight where the picture is too low for the five: the middle of the move once solved, the opposing king before. */
  focusRow: number;
  /** Solved: where the move arrives, and how many squares away it came from (negative: from the left, from above). */
  move: { square: Square; col: number; row: number; fromCol: number; fromRow: number } | null;
};

/**
 * Part of a position shown on a card, seen from the side to move (or from `view`). Before the answer, the frame depends on the opposing king and the number of
 * pieces only, never on the solution; `solution` (UCI) plays the move and keeps it in the frame.
 */
export function cardPosition(fen: string, solution?: string, view?: "w" | "b"): CardPosition | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const side = view ?? chess.turn();
  const place = (square: string) => {
    const file = square.charCodeAt(0) - 97, rank = Number(square[1]) - 1;
    return side === "w" ? { col: file, row: 7 - rank } : { col: 7 - file, row: rank };
  };
  let from: string | null = null, to: string | null = null;
  if (solution) {
    try {
      const played = chess.move({ from: solution.slice(0, 2), to: solution.slice(2, 4), promotion: solution[4] });
      from = played.from; to = played.to;
    } catch { /* Unknown solution: the position alone. */ }
  }
  const all = chess.board().flat().flatMap((cell) => cell ? [{ square: cell.square, piece: `${cell.color}${cell.type.toUpperCase()}` as CardPiece["piece"], ...place(cell.square) }] : []);
  const king = all.find(({ piece }) => piece === (side === "w" ? "bK" : "wK"));
  const score = (top: number) => {
    const shown = (row: number | undefined) => row !== undefined && row >= top && row < top + CARD_ROWS;
    return all.filter(({ row }) => shown(row)).length + (shown(king?.row) ? 50 : 0)
      + (to && shown(place(to).row) ? 400 : 0) + (from && shown(place(from).row) ? 100 : 0);
  };
  let top = 0;
  for (let next = 1; next <= 8 - CARD_ROWS; next++) if (score(next) > score(top)) top = next;
  const target = to ? place(to) : null, origin = from ? place(from) : null;
  return {
    pieces: all.filter(({ row }) => row >= top && row < top + CARD_ROWS).map((piece) => ({ ...piece, row: piece.row - top })),
    topLeftLight: top % 2 === 0,
    focus: target?.col ?? king?.col ?? 0,
    focusRow: Math.min(CARD_ROWS - 1, Math.max(0, (target && origin ? (target.row + origin.row) / 2 : king?.row ?? 0) - top)),
    move: target && origin ? { square: to as Square, col: target.col, row: target.row - top, fromCol: origin.col - target.col, fromRow: origin.row - target.row } : null,
  };
}
