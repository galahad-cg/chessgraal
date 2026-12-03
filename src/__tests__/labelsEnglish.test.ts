import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import { hasEnglishLabel, lbl } from "../i18n/labels";
import { WEAKNESS_META } from "../lib/diagnosticWeaknesses";
import { STRENGTH_LABELS, computeStrengths } from "../lib/diagnosticStrengths";
import { ENDGAME_LABELS } from "../lib/endgameStats";
import { PHASE_LABELS } from "../lib/phases";
import { FLAWS } from "../lib/recurringFlaw";
import { TACTIC_THEMES } from "../lib/tacticThemes";

afterEach(() => setActiveLanguage("fr"));

/** All the French texts of the label tables. */
function frenchTexts(): string[] {
  const texts = [
    ...TACTIC_THEMES.flatMap(({ label, idea }) => [label, idea]),
    ...Object.values(PHASE_LABELS),
    ...Object.values(ENDGAME_LABELS),
    ...Object.values(WEAKNESS_META).flatMap(({ tierLabel, title, planLabel, rule, tips, drill }) => [tierLabel, title, planLabel, rule, ...tips, drill]),
    ...FLAWS.flatMap(({ label, did, advice }) => [label, did, advice]),
    ...Object.values(STRENGTH_LABELS),
    "Pion en prise", "Pièce en prise", "Motif :",
  ];
  return texts;
}

describe("Libellés en anglais", () => {
  it("traduit chaque libellé de données", () => {
    setActiveLanguage("fr");
    const french = frenchTexts();
    expect(french.length).toBeGreaterThan(60);
    expect(french.filter((text) => !hasEnglishLabel(text))).toEqual([]);
  });

  it("lit les tables dans la langue active, sans toucher au français", () => {
    setActiveLanguage("en");
    expect(TACTIC_THEMES.find((theme) => theme.id === "fork")?.label).toBe("Fork");
    expect(PHASE_LABELS.middlegame).toBe("Middlegame");
    expect(WEAKNESS_META.safety.tips).toHaveLength(4);
    expect(WEAKNESS_META.safety.tips[0]).not.toMatch(/\b(tu|ton|tes)\b/i);
    setActiveLanguage("fr");
    expect(TACTIC_THEMES.find((theme) => theme.id === "fork")?.label).toBe("Fourchette");
    expect(lbl("Mat")).toBe("Mat");
    expect(computeStrengths([])).toEqual([]);
  });
});
