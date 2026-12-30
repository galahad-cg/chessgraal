import type { AdaptiveEntry, HintLevel } from "./adaptive";

/** Level reached at the second hint on screen (“Hint 2/3”): the first one goes straight to level 2. */
const SECOND_HINT: HintLevel = 3;

/** Share of a session given to the exercises missed last time and the reviews due. */
export const REVIEW_SHARE = 0.4;

/** Failed, solution shown, or found with two hints, the last time it was played. */
export const wasMissed = (entry: Pick<AdaptiveEntry, "lastOk" | "lastHints"> | null | undefined): boolean =>
  Boolean(entry) && (!entry!.lastOk || entry!.lastHints >= SECOND_HINT);

/** The exercises missed last, most recent first: they come back in the next session, without waiting for their review date. */
export function latestMisses<T>(pool: T[], entryOf: (item: T) => AdaptiveEntry | null | undefined, count: number): T[] {
  return pool
    .filter((item) => wasMissed(entryOf(item)))
    .sort((a, b) => Date.parse(entryOf(b)!.lastAt) - Date.parse(entryOf(a)!.lastAt))
    .slice(0, Math.max(0, count));
}

/** Puts the missed exercises at random places among the others. The first `kept` places stay as they are: a session does not open on a failure. */
export function scatter<T>(missed: T[], others: T[], random: () => number = Math.random, kept = 1): T[] {
  const result = [...others];
  for (const item of missed) {
    const from = Math.min(kept, result.length);
    result.splice(from + Math.floor(random() * (result.length - from + 1)), 0, item);
  }
  return result;
}
