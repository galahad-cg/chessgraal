import { reviewPgn } from "../lib/review";

const depths: number[] = [];
let failDeep = false;

/** At a shallow depth, 1. e4 looks like a blunder (the engine sees White +3.00 before and after, from each side to move); deeper, the position is balanced. */
vi.mock("../lib/stockfish", async () => {
  const actual = await vi.importActual<typeof import("../lib/stockfish")>("../lib/stockfish");
  return {
    ...actual,
    StockfishEngine: class {
      async evaluate(_fen: string, depth: number) {
        depths.push(depth);
        if (depth >= 24 && failDeep) throw new Error("engine crashed");
        return { scoreCp: depth >= 24 ? 20 : 300, mate: null, pv: ["e2e4"], depth };
      }
      stop() {}
      terminate() {}
      cancel() {}
    },
  };
});

beforeEach(() => {
  localStorage.clear();
  depths.length = 0;
  failDeep = false;
});

describe("reviewPgn : second pass sur les erreurs", () => {
  it("cherche plus profond les erreurs et gaffes, et corrige leur verdict", async () => {
    const labels: string[] = [];
    const deepCalls: Array<[number, number]> = [];
    const fractions: number[] = [];
    const result = await reviewPgn("1. e4 e5 *", 12, (done, total, label, deep) => {
      labels.push(label);
      fractions.push(done / total);
      if (deep) deepCalls.push([done, total]);
    });
    expect(depths.some((depth) => depth === 24)).toBe(true);
    expect(["mistake", "blunder"]).not.toContain(result.moves[0].classification);
    expect(labels.some((label) => /Approfondissement|Deepening/.test(label))).toBe(true);
    // One bar for both passes: it never goes back, the second pass fills its last part and it ends full.
    expect(deepCalls.length).toBeGreaterThan(0);
    expect(deepCalls[0][0] / deepCalls[0][1]).toBeGreaterThanOrEqual(0.8);
    for (let i = 1; i < fractions.length; i++) expect(fractions[i]).toBeGreaterThanOrEqual(fractions[i - 1]);
    expect(fractions[fractions.length - 1]).toBe(1);
  });

  it("garde l'analyse rapide si la seconde passe échoue", async () => {
    failDeep = true;
    const result = await reviewPgn("1. e4 e5 *", 12, () => {});
    expect(result.moves).toHaveLength(2);
    expect(["mistake", "blunder"]).toContain(result.moves[0].classification);
  });

  it("ne repasse pas à la profondeur maximale réglée", async () => {
    await reviewPgn("1. e4 e5 *", 24, () => {});
    expect(depths.every((depth) => depth === 24)).toBe(true);
    expect(depths).toHaveLength(3);
  });
});
