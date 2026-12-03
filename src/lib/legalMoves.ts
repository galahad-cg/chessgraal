import { Chess, type Move, type Square } from "chess.js";

/** The fields of a chess.js verbose move that the tactical detection reads. */
export type LegalMove = Pick<Move, "color" | "from" | "to" | "piece" | "captured" | "promotion" | "flags" | "san" | "lan" | "before" | "after">;

/** Move as chess.js 1.x generates it internally (squares in 0x88, flags as bits). */
type InternalMove = Pick<Move, "color" | "piece" | "captured" | "promotion"> & { from: number; to: number; flags: number };

// Same order as chess.js's flags: the resulting string is identical to `Move.flags`.
const FLAG_LETTERS: ReadonlyArray<readonly [number, string]> = [[1, "n"], [2, "c"], [4, "b"], [8, "e"], [16, "p"], [32, "k"], [64, "q"], [128, "-"]];

const squareName = (square: number) => ("abcdefgh"[square & 15] + "87654321"[square >> 4]) as Move["from"];

/** Light move: the SAN notation and the arrival position, which are costly, are only computed on reading. */
class LazyMove implements LegalMove {
  readonly color: Move["color"];
  readonly from: Move["from"];
  readonly to: Move["to"];
  readonly piece: Move["piece"];
  readonly captured?: Move["captured"];
  readonly promotion?: Move["promotion"];
  readonly flags: string;
  readonly lan: string;
  readonly before: string;
  private played?: Move;
  private readonly knownAfter?: string;

  constructor(before: string, internal: InternalMove, after?: string) {
    this.before = before;
    this.knownAfter = after;
    this.color = internal.color;
    this.piece = internal.piece;
    this.from = squareName(internal.from);
    this.to = squareName(internal.to);
    this.flags = FLAG_LETTERS.filter(([bit]) => internal.flags & bit).map(([, letter]) => letter).join("");
    this.lan = this.from + this.to;
    if (internal.captured) this.captured = internal.captured;
    if (internal.promotion) {
      this.promotion = internal.promotion;
      this.lan += internal.promotion;
    }
  }

  private play(): Move {
    this.played ??= new Chess(this.before).move({ from: this.from, to: this.to, promotion: this.promotion });
    return this.played;
  }

  get san(): string { return this.play().san; }
  get after(): string { return this.knownAfter ?? this.play().after; }
}

/**
 * Equivalent of `position.moves({ verbose: true })` (same moves, same order, same fields) at far lower cost:
 * chess.js 1.x regenerates all the legal moves for the notation of each one and computes two FENs per move.
 * Relies on chess.js's internal generation; `legalMoves.test.ts` checks the equivalence field by field.
 */
export function legalMoves(position: Chess): LegalMove[] {
  const internals = (position as unknown as Internals)._moves({ legal: true });
  const before = position.fen();
  return internals.map((internal) => new LazyMove(before, internal));
}

type Internals = { _moves(options: { legal: boolean; square?: Square }): InternalMove[]; _makeMove(move: InternalMove): void; _undoMove(): unknown };

/**
 * Legal captures on `square` by the side to move, as `position.moves({ verbose: true })` would list them (same moves) but
 * far cheaper: only the pieces that attack the square are examined, and no notation is computed (each `Move` of chess.js 1.x
 * regenerates every legal move to write its SAN).
 */
export function legalCapturesOn(position: Chess, square: Square): { from: Square; piece: Move["piece"] }[] {
  const internal = position as unknown as Internals;
  return position.attackers(square, position.turn()).flatMap((from) =>
    internal._moves({ legal: true, square: from }).filter((move) => move.captured && squareName(move.to) === square).map((move) => ({ from, piece: move.piece })),
  );
}

/** Squares that the piece on `square` can legally capture (the side to move is its own), with no notation computed. */
export function legalCaptureSquares(position: Chess, square: Square): Square[] {
  return (position as unknown as Internals)._moves({ legal: true, square }).filter((move) => move.captured).map((move) => squareName(move.to));
}

/**
 * Plays `move` (a legal move of `position`) on `position` itself, runs `read` on the resulting position and takes the move back:
 * the result of `read` is what a copy of the position with `move()` played would give, without the FEN round trip and the
 * notation chess.js 1.x computes for each `move()`. `read` must not keep the position, which is restored on return.
 */
export function withMovePlayed<T>(position: Chess, move: Pick<Move, "from" | "to" | "promotion">, read: (played: Chess) => T): T {
  const internal = position as unknown as Internals;
  const found = internal._moves({ legal: true, square: move.from }).find((candidate) => squareName(candidate.to) === move.to && candidate.promotion === move.promotion);
  if (!found) throw new Error(`Illegal move ${move.from}${move.to}`);
  internal._makeMove(found);
  try {
    return read(position);
  } finally {
    internal._undoMove();
  }
}

/**
 * Arrival square of the first legal move (in `legalMoves` order) that checkmates, or null: the same answer as playing each
 * `moves({ verbose: true })` move and asking `isCheckmate()`, without the notation chess.js 1.x computes for every `move()`.
 * The position is returned to its original state.
 */
export function firstMatingSquare(position: Chess): Square | null {
  const internal = position as unknown as Internals;
  for (const move of internal._moves({ legal: true })) {
    internal._makeMove(move);
    const mate = position.isCheckmate();
    internal._undoMove();
    if (mate) return squareName(move.to);
  }
  return null;
}

/**
 * Like `legalMoves`, but the arrival position of each move is computed upfront, as chess.js does for `Move.after`
 * (play the move, read the FEN, take it back): to filter moves on their arrival position without paying for their notation.
 * The position is returned to its original state.
 */
export function legalMovesWithAfter(position: Chess): LegalMove[] {
  const internal = position as unknown as Internals;
  const before = position.fen();
  return internal._moves({ legal: true }).map((move) => {
    internal._makeMove(move);
    const after = position.fen();
    internal._undoMove();
    return new LazyMove(before, move, after);
  });
}
