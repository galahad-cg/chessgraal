const ANALYSIS_DEPTH_KEY = "chessgraal-analysis-depth-v1";
/**
 * Desktop: several engines in parallel. Measured on 8 games (696 moves) with the full Stockfish network as judge: faults misjudged 8.5 % at 15,
 * 8.2 % at 17, 7.5 % at 20, for 2.4 s, 6.3 s and 20 s per game: 17 is the default, 20 is close to the amount of calculation of a Lichess analysis.
 */
export const DESKTOP_DEPTHS = [13, 15, 17, 20, 25] as const;
/** Touch screen (phone): single-threaded Stockfish WASM is much slower and heats the battery, so nothing beyond 20. */
export const TOUCH_DEPTHS = [13, 15, 17, 20] as const;
export type AnalysisDepth = (typeof DESKTOP_DEPTHS)[number] | (typeof TOUCH_DEPTHS)[number];
const DEFAULT_DEPTH: AnalysisDepth = 17;
const TOUCH_DEFAULT_DEPTH: AnalysisDepth = 13;

/** Depths proposed in the Settings on this device; a stored value outside the list falls back to the default. */
export function analysisDepths(): readonly AnalysisDepth[] {
  return isTouchDevice() ? TOUCH_DEPTHS : DESKTOP_DEPTHS;
}

export function isAnalysisDepth(value: number): value is AnalysisDepth {
  return (analysisDepths() as readonly number[]).includes(value);
}

export function isTouchDevice(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

function defaultDepth(): AnalysisDepth {
  return isTouchDevice() ? TOUCH_DEFAULT_DEPTH : DEFAULT_DEPTH;
}

export function loadAnalysisDepth(): AnalysisDepth {
  try {
    const stored = Number(localStorage.getItem(ANALYSIS_DEPTH_KEY));
    return isAnalysisDepth(stored) ? stored : defaultDepth();
  } catch {
    return defaultDepth();
  }
}

export function saveAnalysisDepth(depth: AnalysisDepth): void {
  try {
    localStorage.setItem(ANALYSIS_DEPTH_KEY, String(depth));
  } catch {
    // The depth stays applicable to this session even if local storage is unavailable.
  }
}
