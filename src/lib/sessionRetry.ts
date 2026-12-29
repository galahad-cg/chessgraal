import type { AttemptOutcome, HintLevel } from "./adaptive";

/** Level reached at the second hint on screen (“Hint 2/3”): the first one goes straight to level 2. */
const SECOND_HINT: HintLevel = 3;

/** Failed, solution shown, or found with two hints: the position comes back later in the session. */
export const needsRetry = (outcome: Pick<AttemptOutcome, "ok" | "solutionShown" | "hints">): boolean =>
  !outcome.ok || outcome.solutionShown || outcome.hints >= SECOND_HINT;

/** Exercises between a failed position and its return in the same session: enough to have the solution out of mind. */
export const RETRY_GAP = 3;
/** With fewer exercises left than this, the position would come straight back: it waits for its review the next day. */
export const RETRY_MIN_GAP = 2;

/** Puts the exercise failed at `index` back a few exercises later, once only. Returns the same list when it does not come back. */
export function withRetry<T extends { move?: unknown; retry?: boolean }>(items: T[], index: number): T[] {
  const failed = items[index];
  if (!failed || failed.retry) return items;
  const following = items.slice(index + 1);
  if (following.length < RETRY_MIN_GAP || following.some((item) => item.retry && item.move === failed.move)) return items;
  const at = Math.min(index + 1 + RETRY_GAP, items.length);
  return [...items.slice(0, at), { ...failed, retry: true }, ...items.slice(at)];
}

/** Places of the second tries in a session, kept with an interrupted one. */
export const retryPlaces = (items: { retry?: boolean }[]): number[] => items.flatMap((item, index) => (item.retry ? [index] : []));
