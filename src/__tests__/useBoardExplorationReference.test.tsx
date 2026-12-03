import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EngineEval } from "../lib/types";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const evaluate = vi.fn();

vi.mock("../lib/enginePool", () => ({
  acquireEngine: () => ({ evaluate, release: vi.fn(), cancel: vi.fn() }),
}));

import { useBoardExploration } from "../hooks/useBoardExploration";

const line = (uci: string, scoreCp: number, depth = 14): EngineEval => ({ scoreCp, mate: null, depth, pv: [uci] });
/** Scores from the point of view of the side to move (Black, after a White move). */
const AFTER_SCORES: Record<string, number> = { "4P3": -5, "3P4": 30 };

function explore(reference: { fen: string; line: EngineEval } | null) {
  return renderHook(() => useBoardExploration({
    baseFen: START,
    baseCaptured: { w: [], b: [] },
    depth: 14,
    disabled: false,
    reference,
    resetKey: 0,
    playBoardSound: () => {},
    onChange: () => {},
  }));
}

describe("useBoardExploration : ligne de référence", () => {
  beforeEach(() => {
    localStorage.clear();
    evaluate.mockReset();
    evaluate.mockImplementation(async (fen: string) => {
      if (fen === START) return line("d2d4", 20);
      const key = Object.keys(AFTER_SCORES).find((marker) => fen.includes(` b `) && fen.split(" ")[0].split("/")[4] === marker);
      return line("e7e5", key ? AFTER_SCORES[key] : 0);
    });
  });

  it("juge le coup contre le coup de la ligne affichée, scoré à la même profondeur que le coup joué", async () => {
    // The displayed line comes from a deeper search (22): its score is not taken over as is.
    const { result } = explore({ fen: START, line: line("e2e4", 80, 22) });
    act(() => { result.current.handleDrop("e2", "e4"); });
    await waitFor(() => expect(result.current.lastMove?.classification).toBe("best"));
    expect(result.current.lastMove?.bestUci).toBe("e2e4");
    expect(result.current.lastMove?.evalBefore?.depth).toBe(14);
    expect(result.current.lastMove?.evalBefore?.scoreCp).toBe(5);
    expect(evaluate.mock.calls.some(([fen]) => fen === START)).toBe(false);
  });

  it("un autre coup que celui de la ligne affichée n'est pas « meilleur »", async () => {
    const { result } = explore({ fen: START, line: line("e2e4", 80, 22) });
    act(() => { result.current.handleDrop("d2", "d4"); });
    await waitFor(() => expect(result.current.lastMove?.isCalculating).toBe(false));
    expect(result.current.lastMove?.bestUci).toBe("e2e4");
    expect(result.current.lastMove?.classification).not.toBe("best");
  });

  it("sans ligne de référence pour cette position, garde la recherche propre", async () => {
    const { result } = explore(null);
    act(() => { result.current.handleDrop("e2", "e4"); });
    await waitFor(() => expect(result.current.lastMove?.bestUci).toBe("d2d4"));
  });
});
