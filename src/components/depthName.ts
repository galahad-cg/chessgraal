import { ANALYSIS_DEPTHS, type AnalysisDepth } from "../lib/analysisDepth";
import { tr } from "../i18n";

const DEPTH_LABEL_KEYS = { 12: "settings.depth.veryFast", 16: "settings.depth.fast", 20: "settings.depth.balanced", 24: "settings.depth.precise" } as const satisfies Record<AnalysisDepth, string>;

/** Descriptive name of a Stockfish depth (« Équilibré »), without the number. */
export function depthName(depth: number): string {
  return depth in DEPTH_LABEL_KEYS ? tr(DEPTH_LABEL_KEYS[depth as AnalysisDepth]) : "";
}

/** Proposed depths, as numeric chips. */
export const DEPTH_CHOICES = ANALYSIS_DEPTHS.map((depth) => ({ value: depth as number, label: String(depth) }));
