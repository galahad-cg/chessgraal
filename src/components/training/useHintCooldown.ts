import { useEffect, useState } from "react";
import { hintWaitSeconds } from "../../lib/hintCooldown";

/** Seconds remaining before the next hint unlocks; goes back to zero at each hint, new move to play or retry. */
export function useHintCooldown(level: number, hasWrongMove: boolean, resetKey: string | number): number {
  const [since, setSince] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = Date.now(); setSince(t); setNow(t); }, [level, resetKey]);
  const left = hintWaitSeconds(level, now - since, hasWrongMove);
  useEffect(() => {
    if (left <= 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [left > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return left;
}
