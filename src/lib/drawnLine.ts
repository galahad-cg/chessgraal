import { Chess } from "chess.js";

/**
 * Sides of the moves drawn as arrows, in the order they were drawn, as long as they can be played one after the other from `fen`.
 * Empty below two moves: a single arrow, or several ideas for the same side, is not a line.
 */
export function drawnLineSides(fen: string, ucis: string[]): ("w" | "b")[] {
  if (ucis.length < 2) return [];
  const sides: ("w" | "b")[] = [];
  try {
    const game = new Chess(fen);
    for (const uci of ucis) {
      const side = game.turn();
      // A pawn reaching the last rank: any piece will do, the arrow does not say which.
      game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: "q" });
      sides.push(side);
    }
  } catch {
    // The first arrow that is not a legal move ends the line (as does a position being edited, which may not be a legal one).
  }
  return sides.length < 2 ? [] : sides;
}
