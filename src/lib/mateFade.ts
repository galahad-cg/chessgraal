import { Chess } from "chess.js";
import { positionKeyOf } from "./adaptive";
import { loadAdaptive } from "./adaptiveStore";
import { applyUci } from "./exerciseSequence";
import { L } from "./hints/core";
import type { ReviewMove } from "./types";

/** Starting point of a faded mate in N: Galahad has already played `stepIndex` moves of the player and their replies. */
export type MateFadeStart = {
  fen: string;
  stepIndex: number;
  expectedUci: string;
  /** Last half-move played (opponent's reply), to mark it on the board. */
  lastUci: string;
  /** Moves played by Galahad, in English algebraic notation (translated on display). */
  sans: string[];
  /** Player's moves remaining until the mate. */
  mateLeft: number;
};

/** Moves always left to the player: mates up to this length are played whole, only longer ones are shortened. */
const MIN_PLAYER_MOVES = 5;

/**
 * Backwards fading of a long mate sequence: the first time, Galahad plays all the moves but the last five;
 * each independent success (review streak) gives one more back to the player, up to the whole sequence.
 * Null when there is nothing to play in advance (mate in 5 or less, sufficient streak, missing line or one that does not mate).
 */
export function mateFadeStart(move: ReviewMove, streak: number): MateFadeStart | null {
  const mate = move.evalBeforeMate;
  const pv = move.pv;
  if (move.repertoire || move.endgame || !mate || !pv || pv.length < 2 * mate - 1) return null;
  const skip = mate - MIN_PLAYER_MOVES - Math.max(0, streak);
  if (skip <= 0) return null;
  const chess = new Chess(move.fenBefore);
  const sans: string[] = [];
  let fen = move.fenBefore;
  for (let i = 0; i < 2 * mate - 1; i += 1) {
    const played = applyUci(chess, pv[i]);
    if (!played) return null;
    if (i < 2 * skip) { sans.push(played.san); fen = chess.fen(); }
  }
  // The line must really mate on the announced move, otherwise we leave the exercise as it is.
  if (!chess.isCheckmate()) return null;
  return { fen, stepIndex: skip, expectedUci: pv[2 * skip], lastUci: pv[2 * skip - 1], sans, mateLeft: mate - skip };
}

/** Faded start according to the review streak recorded for this position. */
export function loadMateFadeStart(move: ReviewMove): MateFadeStart | null {
  try {
    return mateFadeStart(move, loadAdaptive().entries[positionKeyOf(move)]?.streak ?? 0);
  } catch {
    return null;
  }
}

/** What Galahad announces after playing the first moves: the numbered line. The length of the mate is left to the first hint. */
export function mateFadeMessage(move: ReviewMove, start: MateFadeStart): string {
  const [, turn, , , , fullmove] = move.fenBefore.split(" ");
  let number = Number(fullmove) || 1;
  let white = turn === "w";
  const parts: string[] = [];
  start.sans.forEach((san, index) => {
    if (white) parts.push(`${number}. ${san}`);
    else { parts.push(index === 0 ? `${number}… ${san}` : san); number += 1; }
    white = !white;
  });
  const line = parts.join(" ");
  return L(`J’ai joué le début (${line}). Trouve la suite !`, `I played the start (${line}). Find the rest!`);
}
