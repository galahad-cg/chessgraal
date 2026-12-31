import { Chess } from "chess.js";

/** How many of the arrows, from the first one drawn, are moves that can be played one after the other from `fen`. */
export function playableArrows(fen: string, ucis: string[]): number {
  let played = 0;
  try {
    const game = new Chess(fen);
    for (const uci of ucis) {
      // A pawn reaching the last rank: any piece will do, the arrow does not say which.
      game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: "q" });
      played += 1;
    }
  } catch {
    // The first arrow that is not a legal move ends the line (as does a position being edited, which may not be a legal one).
  }
  return played;
}
