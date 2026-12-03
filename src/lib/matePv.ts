import { Chess } from "chess.js";
import { applyUci } from "./exerciseSequence";
import type { EngineEval } from "./types";

/** What the extension needs from the engine (satisfied by a pool engine). */
export type PvEngine = { evaluateMultiPV(fen: string, depth: number, count?: number, budgetMs?: number): Promise<EngineEval[]> };

/** Half-moves of a line that ends on the announced checkmate: `mate` > 0, the side to move mates; < 0, it is mated. */
export const matePlies = (mate: number) => (mate > 0 ? 2 * mate - 1 : -2 * mate);

/** Depth and time of the searches that extend a line: a forced-mate position is solved quickly. */
const EXTEND_DEPTH = 14;
const EXTEND_BUDGET_MS = 3000;
const EXTRA_PLIES = 6;

function replay(fen: string, pv: string[]): Chess | null {
  const chess = new Chess(fen);
  for (const uci of pv) if (!applyUci(chess, uci)) return null;
  return chess;
}

/** True when the line announces a mate that its moves do not reach: the engine cuts it at its search depth. */
export function matePvIsShort(fen: string, line: EngineEval): boolean {
  if (line.mate == null || line.mate === 0 || line.pv.length >= matePlies(line.mate)) return false;
  return !replay(fen, line.pv)?.isGameOver();
}

/**
 * Extends to the announced mate a line that Stockfish has cut (« mate in 15 » but 14 half-moves): we ask for the continuation
 * from the last position, as long as the mate is not on the board. A line without a mate, or already complete, is returned as it is.
 */
export async function completeMatePv(engine: PvEngine, fen: string, line: EngineEval, isCancelled: () => boolean = () => false): Promise<EngineEval> {
  if (!matePvIsShort(fen, line)) return line;
  // The announced mate may come from a shallower analysis: we tolerate a few more half-moves before giving up.
  const target = matePlies(line.mate!) + EXTRA_PLIES;
  const pv = [...line.pv];
  const chess = replay(fen, pv);
  if (!chess) return line;
  while (pv.length < target && !chess.isGameOver() && !isCancelled()) {
    const next = (await engine.evaluateMultiPV(chess.fen(), EXTEND_DEPTH, 1, EXTEND_BUDGET_MS))[0]?.pv ?? [];
    const before = pv.length;
    for (const uci of next) {
      if (pv.length >= target || !applyUci(chess, uci)) break;
      pv.push(uci);
    }
    if (pv.length === before) break;
  }
  return pv.length > line.pv.length ? { ...line, pv } : line;
}
