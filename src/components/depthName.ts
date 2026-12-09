import { analysisDepths, type AnalysisDepth } from "../lib/analysisDepth";
import { tr } from "../i18n";

const DEPTH_LABEL_KEYS = { 10: "settings.depth.veryFast", 15: "settings.depth.fast", 20: "settings.depth.balanced", 25: "settings.depth.precise", 30: "settings.depth.veryPrecise" } as const satisfies Record<AnalysisDepth, string>;

/** Descriptive name of a Stockfish depth (“Équilibré”), without the number. */
export function depthName(depth: number): string {
  return depth in DEPTH_LABEL_KEYS ? tr(DEPTH_LABEL_KEYS[depth as AnalysisDepth]) : "";
}

/** Depths proposed on this device, as numeric chips. */
export const depthChoices = () => analysisDepths().map((depth) => ({ value: depth as number, label: String(depth) }));
