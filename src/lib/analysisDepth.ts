const ANALYSIS_DEPTH_KEY = "chessgraal-analysis-depth-v1";
/** 12: very fast analysis (less stable evaluations, especially on phone); an old value outside the list (10, 15, 18 or 22) falls back to the default. */
export const ANALYSIS_DEPTHS = [12, 16, 20, 24] as const;
export type AnalysisDepth = (typeof ANALYSIS_DEPTHS)[number];
const DEFAULT_DEPTH: AnalysisDepth = 20;
/** Touch screen (phone): single-threaded Stockfish WASM is much slower there, the default depth is the lowest (changeable in the Settings). */
const TOUCH_DEFAULT_DEPTH: AnalysisDepth = 16;

export function isAnalysisDepth(value: number): value is AnalysisDepth {
  return (ANALYSIS_DEPTHS as readonly number[]).includes(value);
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
