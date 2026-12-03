import { reviewPgn } from "../lib/review";

/** The first engine that receives the "blocked" position will never answer; the others answer right away. */
let hung = false;

vi.mock("../lib/stockfish", async () => {
  const actual = await vi.importActual<typeof import("../lib/stockfish")>("../lib/stockfish");
  return {
    ...actual,
    StockfishEngine: class {
      evaluate(fen: string) {
        if (fen.startsWith("rnbqkbnr/pppppppp/8/8/4P3") && !hung) {
          hung = true;
          return new Promise(() => {});
        }
        return Promise.resolve({ scoreCp: 0, mate: null, pv: ["e2e4"], depth: 10 });
      }
      stop() {}
      terminate() {}
      cancel() {}
    },
  };
});

beforeEach(() => {
  localStorage.clear();
  hung = false;
  vi.useFakeTimers();
});

afterEach(() => vi.useRealTimers());

describe("reviewPgn : moteur qui ne répond plus", () => {
  it("fait refaire la position en retard par un moteur libre au lieu d'attendre indéfiniment", async () => {
    const result = reviewPgn("1. e4 e5 2. Nf3 *", 10, () => {});
    await vi.advanceTimersByTimeAsync(25000);
    await expect(result).resolves.toMatchObject({ moves: expect.any(Array) });
    expect(hung).toBe(true);
  });
});
