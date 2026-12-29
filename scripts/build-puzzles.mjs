// Generates src/data/puzzles.json from https://database.lichess.org/lichess_db_puzzle.csv.zst (CC0).
// Usage: node scripts/build-puzzles.mjs <lichess_db_puzzle.csv.zst> [puzzles per theme and per level, default 55]
// Output: [[id, fen, UCI moves, rating, Chessgraal theme], …]. The FEN is the one before the first move (the opponent's).
// Selection: popular, well-calibrated puzzles, at most 9 half-moves, a single main theme (the one we know how to name).
// Then: CHESSGRAAL_RELABEL=1 npx vitest run src/__tests__/puzzleThemes.test.ts (Lichess’s “defensiveMove” and “exposedKing” often say nothing of the solution),
// and node scripts/add-lengths.mjs for enough solutions of every length.
import { writeFileSync } from "node:fs";
import { goodPuzzles } from "./lichess-puzzles.mjs";

const file = process.argv[2];
const perCell = Number(process.argv[3] ?? 55);
if (!file) throw new Error("Usage : node scripts/build-puzzles.mjs <lichess_db_puzzle.csv.zst> [n]");
const MAX_PLIES = 9;

const cells = new Map();
const trim = (list) => list.sort((a, b) => b.score - a.score).slice(0, perCell * 4);
for (const puzzle of goodPuzzles(file)) {
  if (puzzle.plies < 2 || puzzle.plies > MAX_PLIES) continue;
  const cell = `${puzzle.row[4]}:${puzzle.band}`;
  const list = cells.get(cell) ?? [];
  list.push(puzzle);
  cells.set(cell, list.length > perCell * 8 ? trim(list) : list);
}

const rows = [...cells.values()].flatMap((list) => trim(list).slice(0, perCell).map((entry) => entry.row));
rows.sort((a, b) => a[3] - b[3]);
writeFileSync("src/data/puzzles.json", JSON.stringify(rows));
console.log(rows.length, "problèmes,", cells.size, "cases thème × niveau");
