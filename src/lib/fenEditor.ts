/** Editing a FEN square by square: the board may be invalid (no king, for example) during entry. */

export type FenParts = {
  /** 8 ranks of 8 squares, from the 8th rank to the 1st; FEN letter (« P », « k »…) or null. */
  board: (string | null)[][];
  turn: "w" | "b";
  /** Subset of « KQkq », or « - ». */
  castling: string;
};

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const EMPTY_FEN = "8/8/8/8/8/8/8/8 w - - 0 1";

/** Reads a FEN (full or reduced to the placement); null if the placement is malformed. */
export function parseFenParts(fen: string): FenParts | null {
  const [placement, turn = "w", castling = "-"] = fen.trim().split(/\s+/);
  const ranks = (placement ?? "").split("/");
  if (ranks.length !== 8) return null;
  const board: (string | null)[][] = [];
  for (const rank of ranks) {
    const row: (string | null)[] = [];
    for (const char of rank) {
      if (/[1-8]/.test(char)) row.push(...Array<null>(Number(char)).fill(null));
      else if (/[pnbrqkPNBRQK]/.test(char)) row.push(char);
      else return null;
    }
    if (row.length !== 8) return null;
    board.push(row);
  }
  return { board, turn: turn === "b" ? "b" : "w", castling };
}

/** Castling rights still possible: king and rook on their original square. */
export function availableCastling(board: (string | null)[][]): string {
  let rights = "";
  if (board[7][4] === "K" && board[7][7] === "R") rights += "K";
  if (board[7][4] === "K" && board[7][0] === "R") rights += "Q";
  if (board[0][4] === "k" && board[0][7] === "r") rights += "k";
  if (board[0][4] === "k" && board[0][0] === "r") rights += "q";
  return rights;
}

/** Full FEN: castling rights that have become impossible are removed, no en passant. */
export function buildFen({ board, turn, castling }: FenParts): string {
  const placement = board
    .map((row) => row.reduce<string>((text, cell) => (cell ? text + cell : /\d$/.test(text) ? text.slice(0, -1) + (Number(text.slice(-1)) + 1) : text + "1"), ""))
    .join("/");
  const possible = availableCastling(board);
  const rights = [...("KQkq")].filter((right) => castling.includes(right) && possible.includes(right)).join("") || "-";
  return `${placement} ${turn} ${rights} - 0 1`;
}

const squareOf = (board: (string | null)[][], piece: string): [number, number] | null => {
  const row = board.findIndex((line) => line.includes(piece));
  return row < 0 ? null : [row, board[row].indexOf(piece)];
};

/** Removes everything except the kings, so that the position stays playable: they stay in place, or go to e1 and e8 if one is missing. */
export function clearBoard({ board }: FenParts): FenParts {
  const white = squareOf(board, "K");
  const black = squareOf(board, "k");
  const [whiteKing, blackKing] = white && black ? [white, black] : [[7, 4], [0, 4]];
  const cleared = board.map((line) => line.map<string | null>(() => null));
  cleared[whiteKing[0]][whiteKing[1]] = "K";
  cleared[blackKing[0]][blackKing[1]] = "k";
  return { board: cleared, turn: "w", castling: "-" };
}

/** Places a piece (FEN letter) on a square (« e4 »), or removes it with null. */
export function setPiece(parts: FenParts, square: string, piece: string | null): FenParts {
  const column = square.charCodeAt(0) - 97;
  const row = 8 - Number(square[1]);
  const board = parts.board.map((line) => [...line]);
  board[row][column] = piece;
  return { ...parts, board };
}
