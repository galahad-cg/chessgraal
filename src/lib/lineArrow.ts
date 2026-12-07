/** Open variation: the arrow of the move that comes next, at every step, in the colour of the side that plays it. */
export function nextLineArrow(pv: readonly string[] | undefined, ply: number, rootSide: "w" | "b"): { uci: string; side: "w" | "b" } | null {
  const uci = pv?.[ply];
  if (!uci) return null;
  return { uci, side: ply % 2 === 0 ? rootSide : rootSide === "w" ? "b" : "w" };
}
