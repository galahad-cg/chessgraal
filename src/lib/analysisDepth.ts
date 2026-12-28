const ANALYSIS_DEPTH_KEY = "chessgraal-analysis-depth-v1";
/** Desktop: several engines in parallel, up to 30 (as deep as the analysis boards of the big sites). */
export const DESKTOP_DEPTHS = [10, 15, 20, 25, 30] as const;
/** Touch screen (phone): single-threaded Stockfish WASM is much slower and heats the battery, so nothing beyond 20. */
export const TOUCH_DEPTHS = [10, 15, 20] as const;
export type AnalysisDepth = (typeof DESKTOP_DEPTHS)[number] | (typeof TOUCH_DEPTHS)[number];
const DEFAULT_DEPTH: AnalysisDepth = 20;
const TOUCH_DEFAULT_DEPTH: AnalysisDepth = 15;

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
