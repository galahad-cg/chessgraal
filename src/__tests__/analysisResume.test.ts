import { beforeEach, describe, expect, it } from "vitest";
import { clearAnalysisRunning, markAnalysisRunning, takeInterruptedAnalysis } from "../lib/analysisResume";

describe("analyse interrompue par un rechargement", () => {
  beforeEach(() => localStorage.clear());

  it("reprend la partie en cours et la suite de la série, une seule fois", () => {
    markAnalysisRunning({ gameIds: ["a", "b"], openResult: false });
    expect(takeInterruptedAnalysis()).toEqual({ gameIds: ["a", "b"], openResult: false });
    expect(takeInterruptedAnalysis()).toBeNull();
  });

  it("ne reprend rien après une analyse terminée, ni une note trop ancienne ou abîmée", () => {
    markAnalysisRunning({ gameIds: ["a"], openResult: true });
    clearAnalysisRunning();
    expect(takeInterruptedAnalysis()).toBeNull();

    markAnalysisRunning({ gameIds: ["a"], openResult: true });
    expect(takeInterruptedAnalysis(Date.now() + 13 * 60 * 60 * 1000)).toBeNull();

    localStorage.setItem("chessgraal-analysis-running-v1", "{pas du json");
    expect(takeInterruptedAnalysis()).toBeNull();
  });
});
