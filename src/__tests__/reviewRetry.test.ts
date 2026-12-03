import { reviewPgn } from "../lib/review";

let calls = 0;

vi.mock("../lib/stockfish", async () => {
  const actual = await vi.importActual<typeof import("../lib/stockfish")>("../lib/stockfish");
  return {
    ...actual,
    StockfishEngine: class {
      async evaluate() {
        calls += 1;
        if (calls === 1) throw new actual.EngineTimeoutError("lent");
        return { scoreCp: 0, mate: null, pv: ["e2e4"], depth: 10 };
      }
      stop() {}
      terminate() {}
      cancel() {}
    },
  };
});

beforeEach(() => {
  localStorage.clear();
  calls = 0;
});

describe("reviewPgn : position lente", () => {
  it("réessaie une fois et conseille de baisser la profondeur", async () => {
    const labels: string[] = [];
    const result = await reviewPgn("1. e4 e5 *", 10, (_done, _total, label) => labels.push(label));
    expect(result.moves).toHaveLength(2);
    expect(labels.some((label) => /lente/.test(label) && /profondeur/.test(label))).toBe(true);
  });
});

describe("reviewPgn : réanalyse", () => {
  it("réutilise le cache par défaut et repasse toutes les positions au moteur quand il est ignoré", async () => {
    const noProgress = () => {};
    await reviewPgn("1. e4 e5 *", 10, noProgress);
    const afterFirst = calls;
    await reviewPgn("1. e4 e5 *", 10, noProgress);
    expect(calls).toBe(afterFirst);
    await reviewPgn("1. e4 e5 *", 10, noProgress, undefined, true);
    expect(calls).toBe(afterFirst + 3);
  });
});
