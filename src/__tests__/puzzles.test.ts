import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import data from "../data/puzzles.json";
import {
  duePuzzleCount, emptyPuzzleState, isCleanSolve, mateLength, nextRating, parsePuzzleState, pickPuzzles, puzzleLevel, puzzleToMove, recordPuzzleResult,
  solutionLength, type Puzzle,
} from "../lib/puzzles";
import type { TacticThemeId } from "../lib/tacticThemes";
import type { MedalId } from "../lib/themeRatings";

const ok = { ok: true, hints: 0 as const, solutionShown: false, seconds: 5 };
const miss = { ok: false, hints: 0 as const, solutionShown: false, seconds: 5 };
const NOW = Date.UTC(2026, 0, 10);
const bank: Puzzle[] = (data as [string, string, string, number, TacticThemeId][]).map(([id, fen, moves, rating, theme]) => ({ id, fen, moves: moves.split(" "), rating, theme }));

describe("banque embarquée", () => {
  it("contient des problèmes jouables : le coup adverse puis toute la solution sont légaux", () => {
    expect(bank.length).toBeGreaterThan(3000);
    for (const puzzle of bank) {
      const chess = new Chess(puzzle.fen);
      for (const uci of puzzle.moves) {
        const played = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        expect(played, `${puzzle.id} ${uci}`).toBeTruthy();
      }
    }
  }, 30000);
});

describe("puzzleToMove", () => {
  it("part de la position après le coup adverse, au trait du joueur, avec la solution en variante", () => {
    const puzzle = bank.find((entry) => entry.theme === "mate")!;
    const move = puzzleToMove(puzzle)!;
    const start = new Chess(puzzle.fen);
    start.move({ from: puzzle.moves[0].slice(0, 2), to: puzzle.moves[0].slice(2, 4), promotion: puzzle.moves[0][4] });
    expect(move.fenBefore).toBe(start.fen());
    expect(move.color).toBe(start.turn());
    expect(move.bestUci).toBe(puzzle.moves[1]);
    expect(move.pv).toEqual(puzzle.moves.slice(1));
    expect(move.puzzle).toEqual({ id: puzzle.id, rating: puzzle.rating, theme: "mate", setupUci: puzzle.moves[0] });
    expect(move.evalBeforeMate).toBe(Math.ceil((puzzle.moves.length - 1) / 2));
  });

  it("retient la case où le coup adverse vient de prendre, et elle seule", () => {
    const capture = puzzleToMove({ id: "x", fen: "r2qr1k1/1p3ppp/p4n2/8/Pb3P2/1PNQ3P/1BP1n1P1/2KR3R w - - 0 18", moves: ["c3e2", "d8d3", "d1d3", "e8e2"], rating: 1500, theme: "intermezzo" })!;
    expect(capture.exchangeSquare).toBe("e2");
    expect(puzzleToMove({ id: "y", fen: "4k3/8/8/8/8/8/8/4K2R w - - 0 1", moves: ["e1f1", "e8d8"], rating: 1500, theme: "fork" })!.exchangeSquare).toBeUndefined();
  });

  it("n'invente aucune distance de mat pour un thème qui n'en annonce pas", () => {
    expect(puzzleToMove(bank.find((entry) => entry.theme === "fork")!)!.evalBeforeMate).toBeNull();
  });

  it("refuse un problème sans solution ou illisible", () => {
    expect(puzzleToMove({ id: "x", fen: bank[0].fen, moves: [bank[0].moves[0]], rating: 1000, theme: "fork" })).toBeNull();
    expect(puzzleToMove({ id: "y", fen: "pas un fen", moves: ["e2e4", "e7e5"], rating: 1000, theme: "fork" })).toBeNull();
  });
});

describe("classement", () => {
  it("monte plus pour un problème difficile réussi que pour un facile, et baisse sur un échec", () => {
    expect(nextRating(1200, 1600, true, 30)).toBeGreaterThan(nextRating(1200, 1000, true, 30));
    expect(nextRating(1200, 1000, false, 30)).toBeLessThan(1200);
    expect(nextRating(400, 3000, false, 0)).toBe(400);
  });

  it("ne compte comme réussite que le premier coup sans solution ni indice avancé", () => {
    expect(isCleanSolve(ok)).toBe(true);
    expect(isCleanSolve({ ...ok, hints: 1 })).toBe(true);
    expect(isCleanSolve({ ...ok, hints: 2 })).toBe(false);
    expect(isCleanSolve({ ...ok, solutionShown: true })).toBe(false);
    expect(isCleanSolve(miss)).toBe(false);
  });

  it("a single hint costs half a failure, two hints or the solution cost a whole one, in the general rating and the theme's", () => {
    const info = { id: "abc", rating: 1200, theme: "fork" as const, setupUci: "e2e4" };
    const after = (outcome: typeof ok | typeof miss) => { const state = recordPuzzleResult(emptyPuzzleState(), info, outcome, NOW); return [state.rating, state.themes.fork?.rating]; };
    expect(after(miss)).toEqual([1180, 1180]);
    expect(after({ ...ok, hints: 2 })).toEqual([1190, 1190]);
    expect(after({ ...ok, hints: 3 })).toEqual([1180, 1180]);
    expect(after({ ...miss, hints: 2 })).toEqual([1180, 1180]);
    expect(after({ ...ok, hints: 2, solutionShown: true })).toEqual([1180, 1180]);
    expect(after(ok)).toEqual([1220, 1220]);
  });

  it("enregistre le résultat, planifie la révision et garde un journal borné", () => {
    const info = { id: "abc", rating: 1500, theme: "fork" as const, setupUci: "e2e4" };
    let state = recordPuzzleResult(emptyPuzzleState(), info, miss, NOW);
    expect(state.rating).toBeLessThan(1200);
    expect(state.entries.abc.dueAt).toBe(new Date(NOW + 86400000).toISOString());
    expect(state.log[0]).toMatchObject({ id: "abc", ok: false, theme: "fork", puzzleRating: 1500 });
    state = recordPuzzleResult(state, info, ok, NOW + 1000);
    expect(state.entries.abc.dueAt > new Date(NOW + 1000).toISOString()).toBe(true);
    for (let index = 0; index < 250; index += 1) state = recordPuzzleResult(state, info, ok, NOW + index);
    expect(state.log).toHaveLength(200);
  });

  it("niveau d'exercice d'après le classement du problème", () => {
    expect([puzzleLevel(800), puzzleLevel(1400), puzzleLevel(2000)]).toEqual([1, 2, 3]);
  });
});

describe("choix des séances", () => {
  const seeded = () => 0.5;

  it("propose des problèmes neufs proches du classement, sans doublon", () => {
    const picks = pickPuzzles(bank, emptyPuzzleState(), { now: NOW, random: seeded });
    expect(picks).toHaveLength(10);
    expect(new Set(picks.map((puzzle) => puzzle.id)).size).toBe(10);
    for (const puzzle of picks) expect(Math.abs(puzzle.rating - 1200)).toBeLessThan(400);
  });

  it("limite à un thème", () => {
    expect(pickPuzzles(bank, emptyPuzzleState(), { theme: "pin", now: NOW, random: seeded }).every((puzzle) => puzzle.theme === "pin")).toBe(true);
  });

  it("scatters the missed puzzles without going over 40 % of the session, and never opens on one", () => {
    let state = emptyPuzzleState();
    const missed = bank.filter((puzzle) => puzzle.theme === "fork").slice(0, 8);
    for (const puzzle of missed) state = recordPuzzleResult(state, { id: puzzle.id, rating: puzzle.rating, theme: puzzle.theme, setupUci: "" }, miss, NOW - 2 * 86400000);
    const picks = pickPuzzles(bank, state, { now: NOW + 1000, random: seeded });
    const review = picks.filter((puzzle) => state.entries[puzzle.id]);
    expect(review).toHaveLength(4);
    expect(state.entries[picks[0].id]).toBeUndefined();
    expect(picks).toHaveLength(10);
  });

  it("brings a missed puzzle back in the next session, the same day, at a place that varies", () => {
    const [failed] = pickPuzzles(bank, emptyPuzzleState(), { theme: "fork", now: NOW, random: seeded });
    const info = { id: failed.id, rating: failed.rating, theme: failed.theme, setupUci: "" };
    const state = recordPuzzleResult(emptyPuzzleState(), info, miss, NOW);
    const places = new Set([0, 0.3, 0.6, 0.99].map((value) => pickPuzzles(bank, state, { now: NOW + 60000, random: () => value }).findIndex((puzzle) => puzzle.id === failed.id)));
    expect(places.size).toBeGreaterThan(2);
    expect(Math.min(...places)).toBeGreaterThan(0);
    expect(pickPuzzles(bank, state, { theme: "pin", now: NOW + 60000, random: seeded }).some((puzzle) => puzzle.id === failed.id)).toBe(false);
  });

  it("rates a puzzle missed then played again the same day only once", () => {
    const failed = bank.find((puzzle) => puzzle.theme === "fork")!;
    const info = { id: failed.id, rating: failed.rating, theme: failed.theme, setupUci: "" };
    const missed = recordPuzzleResult(emptyPuzzleState(), info, miss, NOW);
    const solved = { ...miss, ok: true, hints: 0 as const, solutionShown: false };
    const again = recordPuzzleResult(missed, info, solved, NOW + 60000);
    expect([again.rating, again.themes]).toEqual([missed.rating, missed.themes]);
    expect(again.entries[failed.id].streak).toBe(1);
    expect(recordPuzzleResult(missed, info, solved, NOW + 2 * 86400000).rating).toBeGreaterThan(missed.rating);
  });

  it("brings an unanswered puzzle back first, in its theme or in a mixed session", () => {
    const left = pickPuzzles(bank, emptyPuzzleState(), { theme: "fork", now: NOW, random: seeded })[4];
    const state = { ...emptyPuzzleState(), open: [{ id: left.id, hints: 0 }] };
    for (const theme of [null, "fork"] as const) {
      const picks = pickPuzzles(bank, state, { theme, now: NOW, random: seeded });
      expect(picks[0].id).toBe(left.id);
      expect(new Set(picks.map((puzzle) => puzzle.id)).size).toBe(10);
    }
    expect(pickPuzzles(bank, state, { theme: "pin", now: NOW, random: seeded }).some((puzzle) => puzzle.id === left.id)).toBe(false);
  });

  it("gives half of the new places to a missed signal, near the rating", () => {
    const forks = (missed?: Set<TacticThemeId>) => pickPuzzles(bank, emptyPuzzleState(), { missed, now: NOW, random: seeded }).filter((puzzle) => puzzle.theme === "fork");
    expect(forks().length).toBeLessThan(5);
    const favoured = forks(new Set(["fork"]));
    expect(favoured).toHaveLength(5);
    for (const puzzle of favoured) expect(Math.abs(puzzle.rating - 1200)).toBeLessThan(400);
  });

  /** Solution lengths drawn over many sessions of a theme at this medal. */
  const lengthsAt = (theme: TacticThemeId, medal: MedalId | null, sessions = 40) => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const state = { ...emptyPuzzleState(), themes: { [theme]: { rating: 1200, played: 12, medal } } };
    return Array.from({ length: sessions }, () => pickPuzzles(bank, state, { theme, now: NOW, random })).flat().map(solutionLength);
  };
  const matesAt = (medal: MedalId | null) => lengthsAt("mate", medal);
  const OTHER_THEMES = [...new Set(bank.map(({ theme }) => theme))].filter((theme) => !["mate", "back-rank", "smothered"].includes(theme));

  it("asks two moves at most in the other themes, then three at bronze, four at gold and more at diamond", () => {
    for (const theme of OTHER_THEMES) {
      const first = theme === "exposed-king" ? 3 : 2;
      const upTo = (last: number) => Array.from({ length: last - first + 1 }, (_, index) => first + index);
      const drawn = (["wood", "bronze", "gold", "diamond"] as const).map((medal) => [...new Set(lengthsAt(theme, medal))].sort());
      expect(drawn.slice(0, 3), theme).toEqual([upTo(first), upTo(3), upTo(4)]);
      expect(Math.max(...drawn[3]), theme).toBeGreaterThan(4);
    }
  });

  it("has enough puzzles behind each of these lengths, the longer ones coming more often", () => {
    for (const theme of OTHER_THEMES) {
      const count = (from: number, to: number) => bank.filter((puzzle) => puzzle.theme === theme && solutionLength(puzzle) >= from && solutionLength(puzzle) <= to).length;
      for (const length of theme === "exposed-king" ? [3, 4] : [2, 3, 4]) expect(count(length, length), `${theme} ${length}`).toBeGreaterThanOrEqual(40);
      expect(count(5, 99), theme).toBeGreaterThanOrEqual(40);
    }
    const forks = lengthsAt("fork", "gold");
    const share = [2, 3, 4].map((length) => forks.filter((drawn) => drawn === length).length);
    expect(share[0]).toBeLessThan(share[1]);
    expect(share[1]).toBeLessThan(share[2]);
  });

  it("asks only mates in 1 without a medal, then one more move per medal", () => {
    const medals: (MedalId | null)[] = [null, "plastic", "wood", "bronze", "silver", "gold", "platinum"];
    expect(medals.map((medal) => [...new Set(matesAt(medal))].sort())).toEqual(medals.map((_, index) => Array.from({ length: index + 1 }, (_, moves) => moves + 1)));
    expect(Math.max(...matesAt("diamond"))).toBeGreaterThan(7);
  });

  it("asks the longer mates more often, without sorting them", () => {
    const lengths = matesAt("wood");
    const share = [1, 2, 3].map((length) => lengths.filter((drawn) => drawn === length).length / lengths.length);
    expect(share[0]).toBeLessThan(share[1]);
    expect(share[1]).toBeLessThan(share[2]);
    const firsts = lengths.filter((_, index) => index % 10 === 0);
    expect(new Set(firsts).size).toBe(3);
  });

  it("has a full first session of mates in 1 in every mate theme, and keeps the rarest lengths rare", () => {
    for (const theme of ["mate", "back-rank", "smothered"]) expect(bank.filter((puzzle) => puzzle.theme === theme && mateLength(puzzle) === 1).length).toBeGreaterThanOrEqual(40);
    const lengths = matesAt("diamond");
    expect(lengths.filter((length) => length > 7).length / lengths.length).toBeLessThan(0.25);
  });

  it("holds the long solutions out of mixed sessions, never a whole theme, and never doubles a puzzle", () => {
    for (let session = 0; session < 20; session += 1) {
      const picks = pickPuzzles(bank, emptyPuzzleState(), { missed: new Set(["mate"]), now: NOW });
      expect(new Set(picks.map((puzzle) => puzzle.id)).size).toBe(10);
      expect(picks.every((puzzle) => solutionLength(puzzle) <= (mateLength(puzzle) ? 1 : puzzle.theme === "exposed-king" ? 3 : 2))).toBe(true);
      expect(picks.some((puzzle) => mateLength(puzzle) === null)).toBe(true);
    }
  });

  it("holds the review of a mate too long until its medal", () => {
    const long = bank.find((puzzle) => puzzle.theme === "mate" && mateLength(puzzle) === 3)!;
    const state = recordPuzzleResult(emptyPuzzleState(), { id: long.id, rating: long.rating, theme: long.theme, setupUci: "" }, miss, NOW);
    expect(duePuzzleCount(state, NOW + 86400000, bank)).toBe(0);
    expect(duePuzzleCount({ ...state, themes: { mate: { rating: 1000, played: 10, medal: "wood" } } }, NOW + 86400000, bank)).toBe(1);
  });

  it("complète avec des problèmes déjà vus quand le thème est épuisé", () => {
    const small = bank.filter((puzzle) => puzzle.theme === "double-check" && solutionLength(puzzle) === 2).slice(0, 6);
    let state = emptyPuzzleState();
    for (const puzzle of small) state = recordPuzzleResult(state, { id: puzzle.id, rating: puzzle.rating, theme: puzzle.theme, setupUci: "" }, ok, NOW);
    expect(pickPuzzles(small, state, { now: NOW + 1000, random: seeded })).toHaveLength(6);
  });
});

describe("stockage", () => {
  it("ignore un état enregistré invalide", () => {
    expect(parsePuzzleState(null)).toEqual(emptyPuzzleState());
    expect(parsePuzzleState({ version: 2, rating: 1500 })).toEqual(emptyPuzzleState());
    const state = parsePuzzleState({ version: 1, rating: 1337, entries: {}, log: [{ id: "a", theme: "pin", puzzleRating: 1000, ok: true, ratingAfter: 1337, at: "" }, "bad", null] });
    expect(state.rating).toBe(1337);
    expect(state.log).toHaveLength(1);
  });
});
