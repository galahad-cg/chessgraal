import { Chess } from "chess.js";
import type { ReviewResult } from "./types";
import { L } from "./hints/core";

/** Pieces captured in a game, by the side that took them (e.g. `w`: black pieces taken by White). */
export type CapturedPieceType = "p" | "n" | "b" | "r" | "q";
export type CapturedPiecesByColor = Record<"w" | "b", CapturedPieceType[]>;

/** Display order of the captured pieces, from the strongest to the weakest. */
export const CAPTURED_PIECE_ORDER: CapturedPieceType[] = ["q", "r", "b", "n", "p"];

const INITIAL_PIECE_COUNTS: Record<CapturedPieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };

/**
 * Captured pieces estimated from the position alone (piece placement of a FEN): what is missing for each
 * side compared to the starting set. Promotions are deduced from the missing pawns. Used when the move
 * history is not available (exercises); the result may differ from the real history if a promoted piece was
 * later captured.
 */
export function capturedPiecesFromFen(fen: string): CapturedPiecesByColor {
  const counts: Record<"w" | "b", Record<CapturedPieceType, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  for (const char of (fen.split(" ")[0] ?? "")) {
    const lower = char.toLowerCase();
    if (!"pnbrq".includes(lower) || lower.length !== 1 || !/[a-z]/i.test(char)) continue;
    counts[char === lower ? "b" : "w"][lower as CapturedPieceType] += 1;
  }

  const captured: CapturedPiecesByColor = { w: [], b: [] };
  for (const owner of ["w", "b"] as const) {
    const capturer = owner === "w" ? "b" : "w";
    const promotions = (["n", "b", "r", "q"] as const).reduce(
      (sum, type) => sum + Math.max(0, counts[owner][type] - INITIAL_PIECE_COUNTS[type]),
      0,
    );
    for (const type of ["q", "r", "b", "n", "p"] as const) {
      const missing = type === "p"
        ? INITIAL_PIECE_COUNTS.p - counts[owner].p - promotions
        : INITIAL_PIECE_COUNTS[type] - counts[owner][type];
      for (let index = 0; index < Math.max(0, missing); index += 1) captured[capturer].push(type);
    }
  }
  return captured;
}

/** Pieces captured after the first `plies` half-moves of the game, then the UCI moves of `continuation` (variation). */
type Capture = readonly ["w" | "b", CapturedPieceType] | null;

/**
 * Captures of the main game, half-move by half-move, replayed only once per analysis (and only up to the
 * requested half-move): the Review asks for several at each displayed move, and chess.js is costly per replayed move.
 */
const mainLineCaptures = new WeakMap<ReviewResult, { chess: Chess; captures: Capture[] }>();

function replay(chess: Chess, uci: string): Capture {
  const played = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  if (!played) throw new Error(L(`Impossible de rejouer le coup ${uci}`, `Cannot replay the move ${uci}`));
  return played.captured && played.captured !== "k" ? [played.color, played.captured] : null;
}

/** Pieces captured after the first `plies` half-moves of the game, then the UCI moves of `continuation` (variation). */
export function getCapturedPieces(result: ReviewResult, plies: number, continuation: string[] = []): CapturedPiecesByColor {
  const initialFen = result.game.positions[0];
  const mainLine = result.game.moves.slice(0, plies);
  let entry = mainLineCaptures.get(result);
  if (!entry) {
    entry = { chess: initialFen ? new Chess(initialFen) : new Chess(), captures: [] };
    mainLineCaptures.set(result, entry);
  }
  while (entry.captures.length < mainLine.length) entry.captures.push(replay(entry.chess, mainLine[entry.captures.length].uci));

  const captured: CapturedPiecesByColor = { w: [], b: [] };
  const add = (capture: Capture) => { if (capture) captured[capture[0]].push(capture[1]); };
  entry.captures.slice(0, mainLine.length).forEach(add);
  if (continuation.length) {
    const fen = result.game.positions[mainLine.length];
    let chess: Chess;
    if (fen) chess = new Chess(fen);
    else {
      chess = initialFen ? new Chess(initialFen) : new Chess();
      for (const move of mainLine) replay(chess, move.uci);
    }
    for (const uci of continuation) add(replay(chess, uci));
  }
  return captured;
}
