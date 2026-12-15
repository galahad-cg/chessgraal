import { beforeEach, describe, expect, it, vi } from "vitest";

const made: { threads: number; terminated: boolean }[] = [];

vi.mock("../lib/stockfish", () => ({
  StockfishEngine: class {
    readonly record: { threads: number; terminated: boolean };
    constructor(public threadCount = 1) {
      this.record = { threads: threadCount, terminated: false };
      made.push(this.record);
    }
    cancel() {}
    terminate() { this.record.terminated = true; }
  },
}));
vi.mock("../lib/engineThreads", () => ({ arrowThreads: () => 4 }));

describe("enginePool", () => {
  beforeEach(() => { made.length = 0; vi.resetModules(); });

  it("never lends a threaded engine to the usual engine, nor the reverse", async () => {
    const { acquireEngine, acquireArrowEngine } = await import("../lib/enginePool");
    acquireArrowEngine().release();
    acquireEngine().release();
    expect(made.map((m) => m.threads)).toEqual([4, 1]);
    // Both are idle in their own list: borrowing again reuses them instead of starting new workers.
    acquireArrowEngine().release();
    acquireEngine().release();
    expect(made).toHaveLength(2);
  });

  it("keeps a single idle threaded engine", async () => {
    const { acquireArrowEngine } = await import("../lib/enginePool");
    const first = acquireArrowEngine();
    const second = acquireArrowEngine();
    first.release();
    second.release();
    expect(made.map((m) => m.terminated)).toEqual([false, true]);
  });
});
