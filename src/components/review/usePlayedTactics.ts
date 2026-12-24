import { useEffect, useMemo, useState } from "react";
import { inputPending } from "../../lib/inputPending";
import { countPlayedTactics, playedTactics } from "../../lib/tacticThemes";
import type { ReviewMove } from "../../lib/types";

/** Number of tactics the player found, worked out in short batches that never hold up the screen; null until it is known. */
export function usePlayedTactics(moves: ReviewMove[]): number | null {
  const [ready, setReady] = useState<ReviewMove[] | null>(null);
  useEffect(() => {
    let index = 0;
    let timer = 0;
    const run = () => {
      if (inputPending()) { timer = window.setTimeout(run, 100); return; }
      const until = performance.now() + 12;
      while (index < moves.length && performance.now() < until) playedTactics(moves[index++]);
      if (index < moves.length) timer = window.setTimeout(run, 8);
      else setReady(moves);
    };
    timer = window.setTimeout(run, 0);
    return () => window.clearTimeout(timer);
  }, [moves]);
  // The themes of each move are cached: once warmed, the count is immediate.
  return useMemo(() => (ready === moves ? countPlayedTactics(moves) : null), [ready, moves]);
}
