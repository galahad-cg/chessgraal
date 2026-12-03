import { describe, expect, it } from "vitest";
import { formatEvaluationShort } from "../lib/reviewFormat";

describe("Évaluation courte de la barre", () => {
  it("écrit le mat en « #n » assez court pour la barre", () => {
    expect(formatEvaluationShort(100000 - 300)).toBe("+#3");
    expect(formatEvaluationShort(-(100000 - 100))).toBe("-#1");
    expect(formatEvaluationShort(100000)).toBe("+#");
  });

  it("garde les centipions inchangés", () => {
    expect(formatEvaluationShort(150)).toBe("+1.50");
    expect(formatEvaluationShort(-30)).toBe("-0.30");
    expect(formatEvaluationShort(undefined)).toBe("—");
  });
});
