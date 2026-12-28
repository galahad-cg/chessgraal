// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AnalysisDock, { FINISHED_MS } from "../components/AnalysisDock";

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("AnalysisDock: finished banner", () => {
  it("closes by itself", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<AnalysisDock running={null} finished={{ gameIds: ["a", "b"] }} games={[]} progress={{ done: 0, total: 0, label: "" }} depth={15} onStop={() => {}} onOpen={() => {}} onDismiss={onDismiss} />);
    act(() => { vi.advanceTimersByTime(FINISHED_MS - 1); });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
