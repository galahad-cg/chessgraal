import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLineVerdicts } from "../hooks/useLineVerdicts";
import { moveKey } from "../lib/positionSession";
import type { MoveClass } from "../lib/types";

const { evaluate, release } = vi.hoisted(() => ({ evaluate: vi.fn(), release: vi.fn() }));
vi.mock("../lib/enginePool", () => ({ acquireEngine: () => ({ evaluate, release }) }));

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const AFTER_C5 = "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";

const run = (props: { enabled?: boolean; skip?: string | null } = {}) => renderHook(() => {
  const [verdicts, setVerdicts] = useState<Record<string, MoveClass>>({});
  useLineVerdicts({ fens: [START, AFTER_E4, AFTER_C5], index: 2, verdicts, setVerdicts, skip: props.skip ?? null, depth: 20, enabled: props.enabled ?? true });
  return verdicts;
});

describe("useLineVerdicts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    evaluate.mockReset().mockResolvedValue({ scoreCp: 0, mate: null, depth: 15, pv: ["e2e4"] });
  });
  afterEach(() => vi.useRealTimers());

  it("judges every move of the line, each position once, at a capped depth", async () => {
    const { result } = run();
    await act(() => vi.runAllTimersAsync());
    expect(Object.keys(result.current).sort()).toEqual([moveKey(AFTER_E4, AFTER_C5), moveKey(START, AFTER_E4)].sort());
    expect(evaluate).toHaveBeenCalledTimes(3);
    expect(evaluate.mock.calls.every((call) => call[1] === 15)).toBe(true);
  });

  it("leaves Galahad's own move alone", async () => {
    const { result } = run({ skip: moveKey(AFTER_E4, AFTER_C5) });
    await act(() => vi.runAllTimersAsync());
    expect(Object.keys(result.current)).toEqual([moveKey(START, AFTER_E4)]);
  });

  it("does nothing while the engine is busy elsewhere or off", async () => {
    run({ enabled: false });
    await act(() => vi.runAllTimersAsync());
    expect(evaluate).not.toHaveBeenCalled();
  });
});
