import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defensivePuzzleTheme, isDefensiveMove, start, themeOf, type Row } from "./puzzleLabels";
import data from "../data/puzzles.json";
import { checksOnBareKing } from "../lib/hints/solution";
import { puzzleToMove } from "../lib/puzzles";
import { motifLesson, TACTIC_THEMES } from "../lib/tacticThemes";

/** After `scripts/build-puzzles.mjs`: CHESSGRAAL_RELABEL=1 npx vitest run src/__tests__/puzzleThemes.test.ts */
it.runIf(process.env.CHESSGRAAL_RELABEL)("range les problèmes “defensiveMove” et “exposedKing” de Lichess sous leur vrai thème", () => {
  const rows = (data as Row[]).flatMap((row): Row[] => {
    if (row[4] !== "defense" && row[4] !== "exposed-king") return [row];
    const theme = themeOf(row);
    return theme ? [[row[0], row[1], row[2], row[3], theme]] : [];
  });
  writeFileSync("src/data/puzzles.json", JSON.stringify(rows));
});

describe("coup défensif", () => {
  it.skipIf(process.env.CHESSGRAAL_RELABEL)("chaque problème “Coup défensif” pare un échec ou une menace dès le premier coup", () => {
    const rows = (data as Row[]).filter((row) => row[4] === "defense");
    expect(rows.length).toBeGreaterThan(30);
    expect(rows.filter((row) => { const { fen, solution } = start(row); return !isDefensiveMove(fen, solution[0]); }).map(([id]) => id)).toEqual([]);
  });

  it("reconnaît la parade d'une menace, pas une poussée de pion en finale", () => {
    expect(isDefensiveMove("1k1r4/pp1bq3/5p2/2p5/2PQ4/6P1/PP4B1/3R2K1 w - - 0 27", "d4d5")).toBe(true);
    expect(isDefensiveMove("8/8/7p/1p2k3/1Pp4P/2P1K3/8/8 b - - 0 44", "h6h5")).toBe(false);
  });

  it("range une course de pions parmi les finales", () => {
    expect(defensivePuzzleTheme("8/p7/1p6/1r5R/1k4K1/7P/8/8 w - - 0 75", "h5b5", [])).toBe("endgame");
  });
});

it("chaque thème de la liste a de quoi remplir plusieurs séances", () => {
  const counts = new Map<string, number>();
  for (const row of data as Row[]) counts.set(row[4], (counts.get(row[4]) ?? 0) + 1);
  expect([...counts].filter(([, count]) => count < 40)).toEqual([]);
});

describe("roi exposé", () => {
  it.skipIf(process.env.CHESSGRAAL_RELABEL)("chaque problème “Roi exposé” enchaîne les échecs sur un roi sans pion pour s'abriter", () => {
    const rows = (data as Row[]).filter((row) => row[4] === "exposed-king");
    expect(rows.length).toBeGreaterThan(30);
    expect(rows.filter((row) => { const { fen, solution } = start(row); return checksOnBareKing(fen, solution) < 2; }).map(([id]) => id)).toEqual([]);
  });

  it("ne compte rien contre un roi abrité ou resté loin de sa rangée", () => {
    expect(checksOnBareKing("6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1", ["d1d8"])).toBe(0);
    expect(checksOnBareKing("6k1/8/8/8/8/8/8/K2R4 w - - 0 1", ["d1d8", "g8g7", "d8d7"])).toBe(2);
  });

  it("parle du roi adverse dans un problème, de ton roi dans tes fautes", () => {
    const row = (data as Row[]).find((entry) => entry[4] === "exposed-king")!;
    const move = puzzleToMove({ id: row[0], fen: row[1], moves: row[2].split(" "), rating: row[3], theme: row[4] })!;
    expect(motifLesson(move)).toContain("Le roi adverse n’a plus de pions");
    expect(TACTIC_THEMES.find(({ id }) => id === "exposed-king")!.idea).toContain("Ton roi");
  });
});
