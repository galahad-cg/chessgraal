import { describe, expect, it } from "vitest";
import { tablebaseLines } from "../lib/tablebaseCoach";
import type { TablebaseResult } from "../lib/tablebase";

const WHITE = "8/8/8/8/8/8/8/K6k w - - 0 1";
const BLACK = "8/8/8/8/8/8/8/K6k b - - 0 1";
const result = (over: Partial<TablebaseResult>): TablebaseResult => ({ outcome: "draw", mateIn: null, checkmate: false, stalemate: false, moves: [], ...over });

describe("tablebaseLines : ce que Galahad dit des tables de finales", () => {
  it("n'a rien à dire sans réponse, sur un mat ou un pat", () => {
    expect(tablebaseLines(null, WHITE)).toEqual([]);
    expect(tablebaseLines(result({ checkmate: true }), WHITE)).toEqual([]);
    expect(tablebaseLines(result({ stalemate: true }), WHITE)).toEqual([]);
  });

  it("nulle : verdict puis les coups qui la tiennent", () => {
    const lines = tablebaseLines(result({ moves: [{ uci: "g7g6", san: "Kg6", outcome: "draw", mateIn: null }, { uci: "g7h6", san: "Kh6", outcome: "loss", mateIn: null }] }), WHITE);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/nulle/);
    expect(lines[1]).toMatch(/Kg6/);
    expect(lines[1]).not.toMatch(/Kh6/);
  });

  it("gain : le camp qui gagne est celui qui a le trait si le résultat est « win », avec le mat quand il est connu", () => {
    const win = result({ outcome: "win", mateIn: 7, moves: [{ uci: "a1a2", san: "Ka2", outcome: "win", mateIn: 7 }] });
    expect(tablebaseLines(win, WHITE)[0]).toMatch(/Blancs gagnent, mat en 7\./);
    expect(tablebaseLines(win, BLACK)[0]).toMatch(/Noirs gagnent, mat en 7\./);
    expect(tablebaseLines(result({ outcome: "loss" }), BLACK)[0]).toMatch(/Blancs gagnent/);
  });

  it("position perdue : seule la meilleure défense est donnée", () => {
    const lost = result({ outcome: "loss", moves: [{ uci: "a1a2", san: "Ka2", outcome: "loss", mateIn: null }, { uci: "a1b1", san: "Kb1", outcome: "loss", mateIn: null }] });
    const lines = tablebaseLines(lost, WHITE);
    expect(lines[1]).toMatch(/Ka2/);
    expect(lines[1]).not.toMatch(/Kb1/);
  });

  it("coup joué : garde le résultat ou le gâche", () => {
    const moves = [{ uci: "a1a2", san: "Ka2", outcome: "win" as const, mateIn: 5 }, { uci: "a1b1", san: "Kb1", outcome: "draw" as const, mateIn: null }, { uci: "a1b2", san: "Kb2", outcome: "loss" as const, mateIn: null }];
    const win = result({ outcome: "win", mateIn: 5, moves });
    expect(tablebaseLines(win, WHITE, "a1a2").at(-1)).toMatch(/garde le gain/);
    expect(tablebaseLines(win, WHITE, "a1b1").at(-1)).toMatch(/laisse échapper le gain/);
    expect(tablebaseLines(win, WHITE, "a1b2").at(-1)).toMatch(/perd/);
    expect(tablebaseLines(win, WHITE, "a1h8")).toHaveLength(2);
  });
});
