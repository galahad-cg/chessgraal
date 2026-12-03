import { squareToCell } from "./boardGeometry";

export type PromotionPiece = "q" | "r" | "b" | "n";

/**
 * Position of the promotion picker on the board: file (0 to 7 from the left of the screen) and the edge from which
 * the choice column starts. The promotion square is always at the board's edge, the column extends towards the centre.
 */
export function promotionPlacement(
  square: string,
  orientation: "white" | "black",
): { column: number; row: number; fromBottom: boolean } {
  const { column, row } = squareToCell(square, orientation);
  return { column, row, fromBottom: row >= 4 };
}
