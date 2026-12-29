import { puzzleRatingDelta } from "../components/training/exerciseMessages";
import { emptyPuzzleState, parsePuzzleState, pickPuzzles, recordPuzzleResult, type Puzzle, type PuzzleState } from "../lib/puzzles";
import type { TacticThemeId } from "../lib/tacticThemes";
import { longestMate, longestTactic, MEDALS, medalAfter, medalWorth, mistakeLevel } from "../lib/themeRatings";

const NOW = Date.parse("2026-11-17T12:00:00Z");
const play = (state: PuzzleState, theme: TacticThemeId, ok: boolean, rating = 1300, times = 1) => {
  let next = state;
  for (let index = 0; index < times; index += 1) next = recordPuzzleResult(next, { id: `${theme}${index}`, rating, theme, setupUci: "" }, { ok, hints: 0, solutionShown: false, seconds: 5 }, NOW + index);
  return next;
};

describe("Elo and medal per theme", () => {
  it("gives the medals one at a time, each with its Elo and its number of puzzles", () => {
    expect(medalAfter(null, 1900, 9)).toBeNull();
    expect(medalAfter(null, 1900, 10)).toBe("plastic");
    // The count alone or the Elo alone is not enough, and a high Elo with many puzzles still skips nothing.
    expect(medalAfter("plastic", 999, 60)).toBe("plastic");
    expect(medalAfter("plastic", 1900, 24)).toBe("plastic");
    expect(medalAfter("plastic", 2100, 300)).toBe("wood");
    expect(medalAfter("diamond", 900, 200)).toBe("diamond");
    expect(MEDALS.map(({ from, puzzles }, index) => medalAfter(MEDALS[index - 1]?.id ?? null, from, puzzles))).toEqual(MEDALS.map(({ id }) => id));
  });

  it("never skips a medal, even with only good answers", () => {
    let state = emptyPuzzleState();
    const won: number[] = [];
    for (let index = 1; index <= 260; index += 1) {
      const held = state.themes.fork?.medal;
      state = play(state, "fork", true, 2200);
      if (state.themes.fork!.medal !== held && state.themes.fork!.medal) won.push(index);
    }
    expect(won).toEqual(MEDALS.map(({ puzzles }) => puzzles));
  });

  it("weighs the general Elo on the same steps", () => {
    expect([medalWorth(1900, 9), medalWorth(1900, 60), medalWorth(1250, 200)]).toEqual([null, "bronze", "bronze"]);
  });

  it("moves only the theme played, and keeps the medal when the Elo drops", () => {
    const up = play(emptyPuzzleState(), "fork", true, 1500, 50);
    expect(up.themes.pin).toBeUndefined();
    const { medal, rating } = up.themes.fork!;
    expect(medal).toBe("bronze");
    const down = play(up, "fork", false, 900, 40);
    expect(down.themes.fork!.rating).toBeLessThan(Math.min(rating, 1200));
    expect(down.themes.fork!.medal).toBe("bronze");
  });

  it("rebuilds the themes of a state saved before them, and rereads them afterwards", () => {
    const state = play(play(emptyPuzzleState(), "fork", true, 1300, 11), "pin", false, 1300, 3);
    const { themes, ...old } = state;
    expect(parsePuzzleState(JSON.parse(JSON.stringify(old))).themes).toEqual(themes);
    expect(parsePuzzleState(JSON.parse(JSON.stringify(state))).themes).toEqual(themes);
    expect(parsePuzzleState({ ...old, themes: { fork: { rating: 1500, played: 20, medal: "unknown" }, pin: "bad" } }).themes).toEqual({ fork: { rating: 1500, played: 20, medal: null } });
  });

  it("chooses a theme's puzzles around the level reached in that theme", () => {
    const bank: Puzzle[] = [1000, 1200, 1800, 2000].map((rating) => ({ id: String(rating), fen: "", moves: [], rating, theme: "fork" }));
    const state: PuzzleState = { ...emptyPuzzleState(), themes: { fork: { rating: 1900, played: 40, medal: "platinum" } } };
    expect(pickPuzzles(bank, state, { theme: "fork", count: 2, now: NOW, random: () => 0 }).map((puzzle) => puzzle.rating).sort()).toEqual([1800, 2000]);
  });

  it("opens one more mating move per medal, from a mate in 1 without any", () => {
    expect([null, ...MEDALS.map(({ id }) => id)].map(longestMate)).toEqual([1, 2, 3, 4, 5, 6, 7, Infinity]);
    expect([null, ...MEDALS.map(({ id }) => id)].map(longestTactic)).toEqual([2, 2, 2, 3, 3, 4, 4, Infinity]);
    expect([null, ...MEDALS.map(({ id }) => id)].map(mistakeLevel)).toEqual([1, 1, 1, 2, 2, 3, 3, 3]);
  });

  it("announces a medal on the puzzle that earns it, not on the next one", () => {
    const nine = play(emptyPuzzleState(), "fork", true, 1300, 9);
    const ten = play(nine, "fork", true);
    expect(puzzleRatingDelta(ten, nine)).toContain("Nouvelle médaille · Fourchette : ");
    expect(puzzleRatingDelta(play(ten, "fork", false), ten)).not.toContain("médaille");
  });
});
