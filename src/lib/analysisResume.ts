/*
 * Analysis interrupted by a page reload (phone reloading the tab after a lock, closed
 * tab): the games left to analyse are noted, and the analysis restarts by itself on reopening,
 * taking up the positions already in cache. An analysis that ran to completion, failed or was stopped clears the note.
 */
const KEY = "chessgraal-analysis-running-v1";
/** Beyond this, the analysis is no longer resumed: the note is too old for its result still to be awaited. */
const RESUME_WITHIN_MS = 12 * 60 * 60 * 1000;

export type InterruptedAnalysis = {
  /** The game being analysed, then those that followed in the series. */
  gameIds: string[];
  /** The Review opened at the end of the analysis (single-game analysis). */
  openResult: boolean;
};

export function markAnalysisRunning(analysis: InterruptedAnalysis): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...analysis, at: Date.now() }));
  } catch {
    // Without storage, the interrupted analysis is simply not resumed.
  }
}

export function clearAnalysisRunning(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Stockage indisponible.
  }
}

/** The interrupted analysis to resume, if there is a recent one; the note is cleared in all cases. */
export function takeInterruptedAnalysis(now = Date.now()): InterruptedAnalysis | null {
  let saved: unknown = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    saved = null;
  }
  clearAnalysisRunning();
  if (!saved || typeof saved !== "object") return null;
  const { gameIds, openResult, at } = saved as Record<string, unknown>;
  if (!Array.isArray(gameIds) || typeof at !== "number" || now - at > RESUME_WITHIN_MS || now < at) return null;
  const ids = gameIds.filter((id): id is string => typeof id === "string" && id.length > 0);
  return ids.length ? { gameIds: ids, openResult: openResult === true } : null;
}
