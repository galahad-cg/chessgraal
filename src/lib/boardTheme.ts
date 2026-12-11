/**
 * Board colours: light/dark squares and coordinates in the colour of the opposite square.
 * The values come from the --board-* variables of the active theme (styles/).
 * Reused by BASE_BOARD_OPTIONS, to be spread into the <Chessboard> options: `options={{ ...BASE_BOARD_OPTIONS, position, ... }}`.
 */
/** Outline in the square's colour: a coordinate stays readable over a square's frame, without cutting its stroke. */
const notationHalo = (color: string) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([x, y]) => `${x}px ${y}px 0 ${color}`).concat(`0 0 3px ${color}`).join(", ");

export const BOARD_THEME = {
  lightSquareStyle: { backgroundColor: "var(--board-light)" },
  darkSquareStyle: { backgroundColor: "var(--board-dark)" },
  lightSquareNotationStyle: { color: "var(--board-dark)", textShadow: notationHalo("var(--board-light)"), fontWeight: 700 },
  darkSquareNotationStyle: { color: "var(--board-light)", textShadow: notationHalo("var(--board-dark)"), fontWeight: 700 },
};

/** Number of squares whose occupant changes between two positions (one move: 2 to 4 squares, castling included). */
export function changedSquares(fenA: string, fenB: string): number {
  const squares = (fen: string) => fen.split(" ")[0].replace(/\d/g, (n) => ".".repeat(Number(n))).replace(/\//g, "");
  const a = squares(fenA);
  const b = squares(fenB);
  let changed = 0;
  for (let i = 0; i < 64; i++) if (a[i] !== b[i]) changed++;
  return changed;
}

export type BoardStep = { fen: string; at: number; animate: boolean; epoch: number };

/**
 * Should the change to `fen` be animated? Yes for a single move, leaving the piece time to slide (`quickMs`) and not right
 * after a drop. Setting a position without animation while an animation runs (`animationMs`) leaves react-chessboard
 * with pieces offset towards their old square: `epoch` then increases, to be put in the board's `key` to remount it.
 */
export function nextBoardStep(previous: BoardStep, fen: string, now: number, o: { measurable: boolean; droppedAt: number; quickMs: number; animationMs: number }): BoardStep {
  if (previous.fen === fen) return previous;
  const changed = changedSquares(previous.fen, fen);
  const animate = changed > 0 && changed <= 4 && o.measurable && now - previous.at > o.quickMs && now - o.droppedAt > o.quickMs;
  const interrupts = !animate && previous.animate && now - previous.at < o.animationMs;
  return { fen, at: now, animate, epoch: previous.epoch + (interrupts ? 1 : 0) };
}

/**
 * Is the board displayed and measurable? react-chessboard throws “Square width not found” if it animates a piece
 * while its square has no width (hidden board, screen rotation, background page): we do not animate then.
 */
export function boardIsMeasurable(id: BoardId): boolean {
  if (typeof document === "undefined") return false;
  const square = document.getElementById(`${id}-square-a1`);
  return square !== null && square.getBoundingClientRect().width > 0;
}

/**
 * One id per board: react-chessboard finds its squares by id in the whole page, and the training screen stays mounted
 * (hidden) behind the others. A shared id made a dragged piece stay still and animations measure the hidden board.
 */
export type BoardId = "review" | "position" | "exercise" | "trap" | "opening" | "puzzle" | "drill";

/** `canDragPiece` of the training boards: only the pieces of the side to move can be picked up (the opponent's cannot, as on any chess site). */
export const canDragSideToMove = (fen: string) => ({ piece }: { piece: { pieceType: string } }): boolean => piece.pieceType[0] === (fen.split(" ")[1] ?? "w");

/** Options common to all the application's boards (Review, Position, exercises). */
export const BASE_BOARD_OPTIONS = {
  ...BOARD_THEME,
  showNotation: true,
  animationDurationInMs: 240,
  // The grabbed piece leaves its square: no transparent ghost at its starting point.
  draggingPieceGhostStyle: { opacity: 0 },
  // A simple tap (finger moving 1 px) must not start a drag: on a loaded phone, the end of the drag
  // came before the next render, the “piece grabbed” state stayed stuck and the piece stayed invisible.
  dragActivationDistance: 8,
  boardStyle: { width: "100%", height: "100%" },
};
