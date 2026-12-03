/** Board square → column and row on screen (0 to 7 from the top-left corner), depending on the orientation. */
export function squareToCell(square: string, orientation: "white" | "black"): { column: number; row: number } {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  return {
    column: orientation === "white" ? file : 7 - file,
    row: orientation === "white" ? 8 - rank : rank - 1,
  };
}
