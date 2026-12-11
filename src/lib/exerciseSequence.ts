import { Chess, type Move, type Square } from "chess.js";
import type { EngineEval } from "./types";

export type OpponentReply = {
  uci: string;
  san: string;
  captured?: boolean;
};

export type UciParts = { from: Square; to: Square; promotion?: string };

/** Breaks down a UCI string (e.g. "e2e4", "e7e8q") into its from, to, promotion components; null if it is not a UCI move. */
export function parseUci(uci: string): UciParts | null {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
  return match ? { from: match[1] as Square, to: match[2] as Square, promotion: match[3] } : null;
}

/**
 * Applies a UCI move on a Chess instance without throwing an exception (a pawn reaching the last rank without a promotion letter becomes a queen).
 */
export function applyUci(chess: Chess, uci: string): Move | null {
  const parts = parseUci(uci);
  if (!parts) return null;
  try {
    return chess.move({ ...parts, promotion: parts.promotion ?? "q" });
  } catch {
    return null;
  }
}

/** Square of the mated king in this position (side to move), or null if there is no mate or if the FEN is invalid. */
export function matedKingSquare(fen: string): string | null {
  try {
    const chess = new Chess(fen);
    return chess.isCheckmate() ? chess.findPiece({ type: "k", color: chess.turn() })[0] ?? null : null;
  } catch {
    return null;
  }
}

/**
 * Determines whether the position or the evaluation implies a forced mate sequence
 * for the player who has just moved.
 *
 * Takes into account the mate from the game's initial analysis (`knownBeforeMate`)
 * even if the one-off local re-evaluation has a lower depth.
 */
export function isForcedMateSequence(
  reference: EngineEval,
  candidate: EngineEval,
  knownBeforeMate?: number | null,
): boolean {
  // Known from the game analysis (e.g. mate in 11 detected at depth 15/18)
  if (knownBeforeMate !== undefined && knownBeforeMate !== null && knownBeforeMate > 0) {
    return true;
  }

  // In the starting position (reference), the side to move had an announced mate > 0
  if (reference.mate !== null && reference.mate > 0) return true;

  // After the move played (candidate), the opponent on the move is mated (mate <= 0)
  if (candidate.mate !== null && candidate.mate <= 0) return true;

  return false;
}

/**
 * Computes the number of moves remaining for the player until checkmate.
 * Example: if candidate.mate === -1, the opponent will play 1 move and then the player will mate (mate in 1).
 */
export function getRemainingMateMoves(
  candidate: EngineEval,
  reference?: EngineEval,
  knownBeforeMate?: number | null,
  /** Number of the player's moves already played before this one (`knownBeforeMate` dates from the starting position). */
  stepIndex = 0,
): number | null {
  if (candidate.mate !== null && candidate.mate <= 0) {
    return Math.abs(candidate.mate);
  }
  if (reference && reference.mate !== null && reference.mate > 1) {
    return reference.mate - 1;
  }
  if (knownBeforeMate !== undefined && knownBeforeMate !== null && knownBeforeMate - stepIndex > 1) {
    return knownBeforeMate - stepIndex - 1;
  }
  return null;
}

/**
 * Determines the opponent's best reply after the player's move.
 * Favours the first line of Stockfish's PV, then the original fallback PV if supplied,
 * then the first resisting legal move.
 */
export function getNextOpponentMove(
  candidate: EngineEval,
  candidatePosition: Chess,
  fallbackUci?: string,
): OpponentReply | null {
  if (candidatePosition.isCheckmate() || candidatePosition.isGameOver()) {
    return null;
  }

  // 1. Try with candidate.pv[0]
  const pvUci = candidate.pv?.[0];
  if (pvUci) {
    const probe = new Chess(candidatePosition.fen());
    const played = applyUci(probe, pvUci);
    if (played) {
      return {
        uci: pvUci,
        san: played.san,
        captured: Boolean(played.captured),
      };
    }
  }

  // 1b. Try with the fallback move from the original analysis (e.g. move.pv[index])
  if (fallbackUci && fallbackUci !== pvUci) {
    const probe = new Chess(candidatePosition.fen());
    const played = applyUci(probe, fallbackUci);
    if (played) {
      return {
        uci: fallbackUci,
        san: played.san,
        captured: Boolean(played.captured),
      };
    }
  }

  // 2. Fallback: first available legal move
  const legalMoves = candidatePosition.moves({ verbose: true });
  if (legalMoves.length === 0) return null;

  const fallback = legalMoves[0];
  const uci = `${fallback.from}${fallback.to}${fallback.promotion ?? ""}`;
  return {
    uci,
    san: fallback.san,
    captured: Boolean(fallback.captured),
  };
}
