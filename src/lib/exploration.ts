import { uciToSan } from "./pgn";
import { expectedScoreLoss } from "./accuracy";
import { mateLengthAfterMove } from "./engineScore";
import type { EngineEval, MoveClass } from "./types";

export type ExplorationMove = {
  uci: string;
  san: string;
  from: string;
  to: string;
  color: "w" | "b";
  fenBefore: string;
  fenAfter: string;
  evalBefore?: EngineEval;
  evalAfter?: EngineEval;
  classification?: MoveClass;
  isCalculating?: boolean;
  bestUci?: string;
  bestSan?: string;
  cpLoss?: number;
  expectedLoss?: number;
};

/**
 * Classifies a move according to its expected-score loss and whether it matches the engine's best move.
 * No centipawn threshold: in a position already played, a big loss in centipawns hardly changes the expected result.
 */
export function classifyMove(expectedLoss: number, isBest: boolean): MoveClass {
  // Brilliant and Excellent require tactical/sacrificial proof or a 2nd line that the pipeline does not compute.
  if (isBest && expectedLoss <= 1) return "best";
  if (expectedLoss <= 1.5) return "excellent";
  if (expectedLoss <= 4) return "good";
  if (expectedLoss <= 8) return "inaccuracy";
  if (expectedLoss <= 18) return "mistake";
  return "blunder";
}

/**
 * A move that keeps a forced mate loses nothing: the convention of 100 cp per extra mate move would classify it
 * as an “inaccuracy”. As fast as the best mate: best or excellent; slower but still forced: good.
 */
export function keptMateClassification(
  before: Pick<EngineEval, "mate">,
  after: Pick<EngineEval, "scoreCp" | "mate">,
  isBest: boolean,
): MoveClass | null {
  const mateLength = mateLengthAfterMove(after);
  if (before.mate === null || before.mate <= 0 || mateLength === null) return null;
  if (mateLength > before.mate) return "good";
  return isBest ? "best" : "excellent";
}

/**
 * Computes the full classification of a move from the Stockfish
 * evaluations before and after the move.
 */
export function evaluateMoveClassification(
  before: EngineEval,
  after: EngineEval,
  playedUci: string,
  fenBefore: string,
): {
  classification: MoveClass;
  cpLoss: number;
  expectedLoss: number;
  bestUci?: string;
  bestSan?: string;
} {
  // Stockfish evaluates the position after the move from the opponent's point of view (new side to move).
  const evalAfterForMover = -after.scoreCp;
  const rawLoss = before.scoreCp - evalAfterForMover;
  const expectedLoss = expectedScoreLoss(before, after);

  const bestUci = before.pv[0] || undefined;
  const isBest = Boolean(bestUci && bestUci === playedUci);
  const keptMate = keptMateClassification(before, after, isBest);
  // Keeping the forced mate costs nothing: no loss displayed and no exercise drawn from this move.
  const cpLoss = keptMate ? 0 : Math.max(0, Math.min(5000, rawLoss));
  const classification = keptMate ?? classifyMove(expectedLoss, isBest);

  // bestSan costs a chess.js construction while most callers (render, review passes) read only the classification: computed on first read.
  let bestSan: string | undefined | null = null;

  return {
    classification,
    cpLoss,
    expectedLoss,
    bestUci,
    get bestSan() {
      if (bestSan === null) {
        bestSan = undefined;
        if (bestUci) {
          try { bestSan = uciToSan(fenBefore, bestUci); } catch { bestSan = undefined; }
        }
      }
      return bestSan;
    },
  };
}

