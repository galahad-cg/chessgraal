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
        if (depth >= 25 && failDeep) throw new Error("engine crashed");
        return { scoreCp: depth >= 25 ? 20 : 300, mate: null, pv: ["e2e4"], depth };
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
    const result = await reviewPgn("1. e4 e5 *", 15, (done, total, label, deep) => {
      labels.push(label);
      fractions.push(done / total);
      if (deep) deepCalls.push([done, total]);
    });
    expect(depths.some((depth) => depth === 25)).toBe(true);
    expect(["mistake", "blunder"]).not.toContain(result.moves[0].classification);
    expect(labels.some((label) => /Approfondissement|Deepening/.test(label))).toBe(true);
    // One bar for both passes: it never goes back, the second pass fills its last part and it ends full.
    expect(deepCalls.length).toBeGreaterThan(0);
    expect(deepCalls[0][0] / deepCalls[0][1]).toBeGreaterThanOrEqual(0.8);
    for (let i = 1; i < fractions.length; i++) expect(fractions[i]).toBeGreaterThanOrEqual(fractions[i - 1]);
    expect(fractions[fractions.length - 1]).toBe(1);
    // The overturned verdict is kept, to show it.
    expect(result.deepPass).toEqual({ depth: 25, moves: expect.any(Number) });
    expect(result.moves[0].deepened).toEqual({ from: expect.stringMatching(/mistake|blunder/) });
    expect(result.moves[0].deepened!.from).not.toBe(result.moves[0].classification);
  });

  it("garde l'analyse rapide si la seconde passe échoue", async () => {
    failDeep = true;
    const result = await reviewPgn("1. e4 e5 *", 15, () => {});
    expect(result.moves).toHaveLength(2);
    expect(["mistake", "blunder"]).toContain(result.moves[0].classification);
    expect(result.moves.some((move) => move.deepened)).toBe(false);
  });

  it("ne repasse pas à la profondeur maximale réglée", async () => {
    const result = await reviewPgn("1. e4 e5 *", 25, () => {});
    expect(depths.every((depth) => depth === 25)).toBe(true);
    expect(depths).toHaveLength(3);
    expect(result.deepPass).toBeUndefined();
  });
});
