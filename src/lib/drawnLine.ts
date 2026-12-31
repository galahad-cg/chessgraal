import { Chess, type Square } from "chess.js";

export type DrawnSide = "w" | "b";

/**
 * Side of each arrow, in the order they were drawn, and how many of them, from the first, can be played one after the other.
 * An arrow belongs to the piece on its departure square, once the moves drawn before it are played: its side depends on
 * nothing drawn later, nor on where it ends, so that its colour never changes. `null`: no piece starts there.
 */
export function drawnSides(fen: string, ucis: string[]): { sides: (DrawnSide | null)[]; played: number } {
  let game: Chess;
  // A position being edited may not be a legal one: its pieces still have a side.
  try { game = new Chess(fen, { skipValidation: true }); } catch { return { sides: ucis.map(() => null), played: 0 }; }
  const arrived = new Map<string, DrawnSide | null>();
  let played = 0;
  const sides = ucis.map((uci, index) => {
    const from = uci.slice(0, 2), to = uci.slice(2, 4);
    const side = game.get(from as Square)?.color ?? arrived.get(from) ?? null;
    arrived.set(to, side);
    if (played === index) {
      // A pawn reaching the last rank: any piece will do, the arrow does not say which.
      try { game.move({ from, to, promotion: "q" }); played += 1; } catch { /* The first arrow that is not a legal move ends the line. */ }
    }
    return side;
  });
  return { sides, played };
}
