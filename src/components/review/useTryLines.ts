import { useMemo } from "react";
import type { useBoardExploration } from "../../hooks/useBoardExploration";
import { useCandidateLines } from "../../hooks/useCandidateLines";
import { asLineFromBefore } from "../../lib/engineScore";

/**
 * A try on the Review's board gets the arrows of a game move: the best moves of the position it was played from, the
 * try itself ranked among them. They start once the try is judged, with the verdict's best move standing in.
 */
export function useTryLines({ exploration, depth, count, enabled }: { exploration: ReturnType<typeof useBoardExploration>; depth: number; count: number; enabled: boolean }) {
  const last = exploration.lastMove;
  const move = last && !last.isCalculating ? last : null;
  const seed = useMemo(() => (move?.evalBefore ? [move.evalBefore] : undefined), [move?.evalBefore]);
  const playedScore = useMemo(() => (move?.evalAfter ? { uci: move.uci, ...asLineFromBefore(move.evalAfter) } : undefined), [move?.uci, move?.evalAfter]);
  const fen = move?.fenBefore ?? "";
  const lines = useCandidateLines({ fen, depth, count, seed, playedScore, enabled: enabled && move !== null, resetKey: fen });
  return { move, lines };
}
