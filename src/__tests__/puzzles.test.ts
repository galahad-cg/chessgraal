import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import data from "../data/puzzles.json";
import {
  emptyPuzzleState, isCleanSolve, nextRating, parsePuzzleState, pickPuzzles, puzzleLevel, puzzleToMove, recordPuzzleResult, themeResults,
  type Puzzle,
} from "../lib/puzzles";
import type { TacticThemeId } from "../lib/tacticThemes";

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

  it("enregistre le résultat, planifie la révision et garde un journal borné", () => {
    const info = { id: "abc", rating: 1500, theme: "fork" as const, setupUci: "e2e4" };
    let state = recordPuzzleResult(emptyPuzzleState(), info, miss, NOW);
    expect(state.rating).toBeLessThan(1200);
    expect(state.entries.abc.dueAt).toBe(new Date(NOW).toISOString());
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

  it("met les problèmes à revoir en tête, sans dépasser 40 % de la séance", () => {
    let state = emptyPuzzleState();
    const missed = bank.filter((puzzle) => puzzle.theme === "fork").slice(0, 8);
    for (const puzzle of missed) state = recordPuzzleResult(state, { id: puzzle.id, rating: puzzle.rating, theme: puzzle.theme, setupUci: "" }, miss, NOW);
    const picks = pickPuzzles(bank, state, { now: NOW + 1000, random: seeded });
    const review = picks.filter((puzzle) => state.entries[puzzle.id]);
    expect(review).toHaveLength(4);
    expect(picks.slice(0, 4).every((puzzle) => state.entries[puzzle.id])).toBe(true);
    expect(picks).toHaveLength(10);
  });

  it("gives half of the new places to a missed signal, near the rating", () => {
    const forks = (missed?: Set<TacticThemeId>) => pickPuzzles(bank, emptyPuzzleState(), { missed, now: NOW, random: seeded }).filter((puzzle) => puzzle.theme === "fork");
    expect(forks().length).toBeLessThan(5);
    const favoured = forks(new Set(["fork"]));
    expect(favoured).toHaveLength(5);
    for (const puzzle of favoured) expect(Math.abs(puzzle.rating - 1200)).toBeLessThan(400);
  });

  it("complète avec des problèmes déjà vus quand le thème est épuisé", () => {
    const small = bank.filter((puzzle) => puzzle.theme === "double-check").slice(0, 6);
    let state = emptyPuzzleState();
    for (const puzzle of small) state = recordPuzzleResult(state, { id: puzzle.id, rating: puzzle.rating, theme: puzzle.theme, setupUci: "" }, ok, NOW);
    expect(pickPuzzles(small, state, { now: NOW + 1000, random: seeded })).toHaveLength(6);
  });
});

describe("thèmes et stockage", () => {
  it("classe les thèmes du plus faible au plus fort, à partir d'un minimum de problèmes", () => {
    const entry = (theme: TacticThemeId, okay: boolean) => ({ id: Math.random().toString(), theme, puzzleRating: 1200, ok: okay, ratingAfter: 1200, at: "" });
    const log = [entry("pin", false), entry("pin", false), entry("pin", true), entry("fork", true), entry("fork", true), entry("fork", true), entry("mate", true)];
    expect(themeResults(log).map((result) => result.theme)).toEqual(["pin", "fork"]);
    expect(themeResults(log, 1).map((result) => result.theme)).toEqual(["pin", "fork", "mate"]);
  });

  it("ignore un état enregistré invalide", () => {
    expect(parsePuzzleState(null)).toEqual(emptyPuzzleState());
    expect(parsePuzzleState({ version: 2, rating: 1500 })).toEqual(emptyPuzzleState());
    const state = parsePuzzleState({ version: 1, rating: 1337, entries: {}, log: [{ id: "a", theme: "pin", puzzleRating: 1000, ok: true, ratingAfter: 1337, at: "" }, "bad", null] });
    expect(state.rating).toBe(1337);
    expect(state.log).toHaveLength(1);
  });
});
