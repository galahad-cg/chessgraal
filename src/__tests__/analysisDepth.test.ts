import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { depthName } from "../components/depthName";
import { analysisDepths, loadAnalysisDepth } from "../lib/analysisDepth";

const KEY = "chessgraal-analysis-depth-v1";
const touch = (coarse: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: coarse && query === "(pointer: coarse)" }));

describe("analysis depth", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("proposes 13 to 25 on desktop, 17 by default", () => {
    touch(false);
    expect(analysisDepths()).toEqual([13, 15, 17, 20, 25]);
    expect(loadAnalysisDepth()).toBe(17);
  });

  it("proposes 13 to 20 on a touch screen, 13 by default", () => {
    touch(true);
    expect(analysisDepths()).toEqual([13, 15, 17, 20]);
    expect(loadAnalysisDepth()).toBe(13);
  });

  it("keeps a depth still in the list, and replaces a withdrawn one by the default", () => {
    touch(false);
    localStorage.setItem(KEY, "20");
    expect(loadAnalysisDepth()).toBe(20);
    for (const withdrawn of ["10", "30"]) {
      localStorage.setItem(KEY, withdrawn);
      expect(loadAnalysisDepth()).toBe(17);
    }
    touch(true);
    localStorage.setItem(KEY, "25");
    expect(loadAnalysisDepth()).toBe(13);
  });

  it("names every depth of the list differently", () => {
    for (const coarse of [false, true]) {
      touch(coarse);
      const names = analysisDepths().map(depthName);
      expect(names.every(Boolean)).toBe(true);
      expect(new Set(names).size).toBe(names.length);
    }
  });
});
