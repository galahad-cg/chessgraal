import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("engineActivity", () => {
  beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());

  const load = () => import("../lib/engineActivity");

  it("turns busy after a short delay and rests a little after the work ends", async () => {
    const { trackEngineWork, isEngineBusy, BUSY_AFTER_MS, IDLE_AFTER_MS } = await load();
    let finish!: () => void;
    const work = trackEngineWork(new Promise<void>((resolve) => { finish = resolve; }));
    expect(isEngineBusy()).toBe(false);
    vi.advanceTimersByTime(BUSY_AFTER_MS);
    expect(isEngineBusy()).toBe(true);
    finish();
    await work;
    vi.advanceTimersByTime(IDLE_AFTER_MS - 1);
    expect(isEngineBusy()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(isEngineBusy()).toBe(false);
  });

  it("ignores work that is over before the delay, and stays busy between two computations", async () => {
    const { trackEngineWork, isEngineBusy, BUSY_AFTER_MS, IDLE_AFTER_MS } = await load();
    await trackEngineWork(Promise.resolve());
    vi.advanceTimersByTime(BUSY_AFTER_MS + IDLE_AFTER_MS);
    expect(isEngineBusy()).toBe(false);

    let finishFirst!: () => void;
    const first = trackEngineWork(new Promise<void>((resolve) => { finishFirst = resolve; }));
    vi.advanceTimersByTime(BUSY_AFTER_MS);
    finishFirst();
    await first;
    vi.advanceTimersByTime(IDLE_AFTER_MS - 100);
    let finishSecond!: () => void;
    const second = trackEngineWork(new Promise<void>((resolve) => { finishSecond = resolve; }));
    vi.advanceTimersByTime(IDLE_AFTER_MS);
    expect(isEngineBusy()).toBe(true);
    finishSecond();
    await second;
  });

  it("a failed or cancelled computation stops counting, and listeners are told", async () => {
    const { trackEngineWork, isEngineBusy, subscribeEngineActivity, BUSY_AFTER_MS, IDLE_AFTER_MS } = await load();
    const seen: boolean[] = [];
    const unsubscribe = subscribeEngineActivity(() => seen.push(isEngineBusy()));
    let fail!: (error: Error) => void;
    const work = trackEngineWork(new Promise<void>((_, reject) => { fail = reject; }));
    vi.advanceTimersByTime(BUSY_AFTER_MS);
    fail(new Error("cancelled"));
    await expect(work).rejects.toThrow("cancelled");
    vi.advanceTimersByTime(IDLE_AFTER_MS);
    expect(seen).toEqual([true, false]);
    unsubscribe();
  });
});
