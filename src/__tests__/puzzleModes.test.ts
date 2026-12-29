import { describe, expect, it } from "vitest";
import type { Puzzle, PuzzleLogEntry } from "../lib/puzzles";
import { dailyStatus, dailyStreak, parseDailyState, parseTimedState, pickDailyPuzzle, recordTimedRun, syncDaily, timedSequence, timedVerdict } from "../lib/puzzleModes";

const puzzle = (id: string, rating: number): Puzzle => ({ id, fen: "8/8/8/8/8/8/8/8 w - - 0 1", moves: ["a1a2", "a2a3"], rating, theme: "fork" });
const bank = Array.from({ length: 40 }, (_, index) => puzzle(`p${index}`, 600 + index * 50));
const logEntry = (id: string, ok: boolean, at: Date): PuzzleLogEntry => ({ id, theme: "fork", puzzleRating: 1200, ok, ratingAfter: 1200, at: at.toISOString() });
const never = () => false;

describe("problème du jour", () => {
  it("même tirage le même jour, au-dessus du classement et pas encore travaillé", () => {
    const first = pickDailyPuzzle(bank, 1200, "2026-11-20", never)!;
    expect(pickDailyPuzzle(bank, 1200, "2026-11-20", never)!.id).toBe(first.id);
    expect(first.rating).toBeGreaterThanOrEqual(1400);
    expect(first.rating).toBeLessThanOrEqual(1600);
    const seen = (id: string) => id !== "p30";
    expect(pickDailyPuzzle(bank, 1200, "2026-11-20", seen)!.id).toBe("p30");
  });

  it("au-delà du haut de la banque, tire parmi les plus difficiles", () => {
    // The bank stops at 2550: nothing is 200 points above 2800.
    expect(pickDailyPuzzle(bank, 2800, "2026-11-20", never)!.rating).toBeGreaterThanOrEqual(1600);
  });

  it("garde le problème tiré dans la journée et marque le jour une fois joué", () => {
    const now = new Date(2026, 10, 20, 15);
    const morning = syncDaily(null, bank, 1200, [], never, new Date(2026, 10, 20, 9))!;
    // The ranking moved during the day: the problem stays the same.
    const afternoon = syncDaily(morning, bank, 1600, [logEntry(morning.id, true, now)], never, now)!;
    expect(afternoon.id).toBe(morning.id);
    expect(afternoon.done).toEqual(["2026-11-20"]);
    expect(dailyStatus(afternoon, [logEntry(morning.id, true, now)])).toBe("solved");
    expect(dailyStatus(afternoon, [logEntry(morning.id, false, now)])).toBe("failed");
    expect(dailyStatus(afternoon, [])).toBe("todo");
    // The next day, new draw, the series holds.
    const tomorrow = syncDaily(afternoon, bank, 1600, [], never, new Date(2026, 10, 21, 8))!;
    expect(tomorrow.day).toBe("2026-11-21");
    expect(dailyStreak(tomorrow, new Date(2026, 10, 21, 8))).toBe(1);
    expect(dailyStreak(tomorrow, new Date(2026, 10, 23, 8))).toBe(0);
  });

  it("ignore un état enregistré mal formé", () => {
    expect(parseDailyState({ version: 2, day: "x", id: "y" })).toBeNull();
    expect(parseDailyState({ version: 1, day: "2026-11-20", id: "p1", done: ["2026-11-20", 3] })!.done).toEqual(["2026-11-20"]);
  });
});

describe("contre la montre", () => {
  it("difficulté croissante, sans doublon, en partant sous le classement", () => {
    const sequence = timedSequence(bank, 1500, () => 0, 20);
    expect(new Set(sequence.map((item) => item.id)).size).toBe(20);
    expect(sequence[0].rating).toBe(1000);
    expect(sequence[19].rating).toBeGreaterThan(sequence[0].rating);
    expect(timedSequence(bank, 400, () => 0, 1)[0].rating).toBe(600);
    const mateInFive = { ...puzzle("long", 1000), moves: Array(10).fill("a1a2") };
    expect(timedSequence([mateInFive, bank[20]], 1500, () => 0).map((item) => item.id)).toEqual(["p20"]);
  });

  it("accepte le coup attendu ou tout mat, refuse le reste", () => {
    const fen = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
    expect(timedVerdict(fen, ["a1a8"], 0, "a1a8")).toBe("solved");
    expect(timedVerdict(fen, ["a1a7", "g8f8", "a7a8"], 0, "a1a8")).toBe("solved"); // other move, but mate
    expect(timedVerdict(fen, ["a1a7", "g8f8", "a7a8"], 0, "a1a7")).toBe("continue");
    expect(timedVerdict(fen, ["a1a8"], 0, "a1a2")).toBe("wrong");
    expect(timedVerdict(fen, ["a1a8"], 0, "a1h8")).toBe("wrong"); // illegal
  });

  it("garde le record et les dernières parties", () => {
    let state = parseTimedState(null);
    state = recordTimedRun(state, 12, 3, Date.UTC(2026, 10, 20));
    state = recordTimedRun(state, 7, 1, Date.UTC(2026, 10, 21));
    expect(state.best).toBe(12);
    expect(state.runs.map((run) => run.score)).toEqual([7, 12]);
    expect(parseTimedState({ version: 1, best: "x" })).toEqual({ version: 1, best: 0, runs: [] });
  });
});
