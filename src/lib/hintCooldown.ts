/** Thinking delays (seconds), according to the level already given (0, 1 unused, 2 motif, 3 piece): none before the motif or the piece, 10 s before the solution alone. Modifiable for the tests. */
export const hintDelays = { seconds: [0, 0, 0, 10] };

/** Seconds to wait before the next hint. A wrong move lifts the wait: only spam is slowed down, not the stuck player. */
export function hintWaitSeconds(level: number, elapsedMs: number, hasWrongMove: boolean, delays: readonly number[] = hintDelays.seconds): number {
  if (hasWrongMove) return 0;
  const delay = delays[Math.min(Math.max(level, 0), delays.length - 1)] ?? 0;
  return Math.max(0, Math.ceil(delay - elapsedMs / 1000));
}
