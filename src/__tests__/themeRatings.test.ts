import { puzzleRatingDelta } from "../components/training/exerciseMessages";
import { emptyPuzzleState, parsePuzzleState, pickPuzzles, recordPuzzleResult, type Puzzle, type PuzzleState } from "../lib/puzzles";
import type { TacticThemeId } from "../lib/tacticThemes";
import { longestMate, longestTactic, MEDALS, medalAfter, mistakeLevel } from "../lib/themeRatings";

const NOW = Date.parse("2026-11-17T12:00:00Z");
const play = (state: PuzzleState, theme: TacticThemeId, ok: boolean, rating = 1300, times = 1) => {
  let next = state;
  for (let index = 0; index < times; index += 1) next = recordPuzzleResult(next, { id: `${theme}${index}`, rating, theme, setupUci: "" }, { ok, hints: 0, solutionShown: false, seconds: 5 }, NOW + index);
  return next;
};

describe("Elo and medal per theme", () => {
  it("gives no medal before ten puzzles, then the one of the Elo reached", () => {
    expect(medalAfter(null, 1900, 9)).toBeNull();
    expect([900, 1000, 1200, 1400, 1600, 1800, 2000].map((rating) => medalAfter(null, rating, 10))).toEqual(["plastic", "wood", "bronze", "silver", "gold", "platinum", "diamond"]);
  });

  it("moves only the theme played, and keeps the medal when the Elo drops", () => {
    const up = play(emptyPuzzleState(), "fork", true, 1500, 12);
    expect(up.themes.pin).toBeUndefined();
    const { medal, rating } = up.themes.fork!;
    expect(medal).toBe("silver");
    const down = play(up, "fork", false, 900, 15);
    expect(down.themes.fork!.rating).toBeLessThan(Math.min(rating, 1200));
    expect(down.themes.fork!.medal).toBe("silver");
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
