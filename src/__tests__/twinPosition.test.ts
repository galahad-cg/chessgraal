import { describe, expect, it } from "vitest";
import { twinKey, twinMotif, twinPosition } from "../lib/twinPosition";
import { emptyPuzzleState, type Puzzle } from "../lib/puzzles";
import type { ReviewMove } from "../lib/types";

const position = (fenBefore: string, bestUci: string, patch: Partial<ReviewMove> = {}) => ({ fenBefore, bestUci, uci: "a1a1", pv: [bestUci], ...patch }) as ReviewMove;
// Nc3-e4 attacks the d6 queen and the f6 rook; Nb3-d4 attacks the c6 queen and the e6 rook: two forks.
const fork = position("4k3/8/3q1r2/8/8/2N5/8/4K3 w - - 0 1", "c3e4");
const otherFork = position("4k3/8/2q1r3/8/8/1N6/8/K7 w - - 0 1", "b3d4");
// A simple capture: the rook takes the undefended queen.
const capture = position("4k3/8/8/8/3q4/8/8/3RK3 w - - 0 1", "d1d4");
const bankFork: Puzzle = { id: "p1", fen: "4k3/8/3q1r2/8/8/2N5/8/4K3 b - - 0 1", moves: ["e8d8", "c3e4"], rating: 1200, theme: "fork" };

describe("twinPosition", () => {
  it("prend le motif de la solution", () => {
    expect(twinMotif(fork)).toBe("fork");
  });

  it("préfère une position des parties du joueur avec le même motif, jamais la position elle-même", () => {
    expect(twinPosition(fork, [fork, capture, otherFork], [bankFork], emptyPuzzleState())).toBe(otherFork);
  });

  it("se rabat sur la banque de problèmes, et rien si aucune position ne reprend le motif", () => {
    const twin = twinPosition(fork, [capture], [bankFork], emptyPuzzleState());
    expect(twin?.puzzle?.id).toBe("p1");
    expect(twinPosition(fork, [capture], [], emptyPuzzleState())).toBeNull();
  });

  it("ne repropose pas une position déjà vue", () => {
    expect(twinPosition(fork, [otherFork], [bankFork], emptyPuzzleState(), new Set([twinKey(otherFork)]))?.puzzle?.id).toBe("p1");
  });
});
