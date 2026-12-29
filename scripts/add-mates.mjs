// Tops up the mates of src/data/puzzles.json, so that every medal opens a length with enough puzzles; the puzzles already there stay.
// Usage: node scripts/add-mates.mjs <lichess_db_puzzle.csv.zst> [puzzles per mate theme and per length, default 40]
import { readFileSync, writeFileSync } from "node:fs";
import { goodPuzzles } from "./lichess-puzzles.mjs";

const file = process.argv[2];
const perLength = Number(process.argv[3] ?? 40);
if (!file) throw new Error("Usage : node scripts/add-mates.mjs <lichess_db_puzzle.csv.zst> [n]");
const BANK = "src/data/puzzles.json";
const MATE_THEMES = new Set(["mate", "back-rank", "smothered"]);

const bank = JSON.parse(readFileSync(BANK, "utf8"));
const known = new Set(bank.map(([id]) => id));
const cellOf = ([, , moves, , theme]) => `${theme} ${moves.split(" ").length / 2}`;
const cells = new Map(); // "theme length" → the candidates of each difficulty band
for (const { row, band, score } of goodPuzzles(file)) {
  if (!MATE_THEMES.has(row[4]) || known.has(row[0])) continue;
  const bands = cells.get(cellOf(row)) ?? new Map();
  bands.set(band, [...(bands.get(band) ?? []), { row, score }].sort((a, b) => b.score - a.score).slice(0, perLength));
  cells.set(cellOf(row), bands);
}

const added = [];
for (const [cell, bands] of [...cells].sort()) {
  let missing = perLength - bank.filter((row) => cellOf(row) === cell).length;
  // One from each band in turn: a new length opens with easy ones too.
  const lists = [...bands].sort(([a], [b]) => a - b).map(([, list]) => list);
  const before = added.length;
  while (missing > 0 && lists.some((list) => list.length)) {
    for (const list of lists) if (missing > 0 && list.length) { added.push(list.shift().row); missing -= 1; }
  }
  if (added.length > before) console.log(cell, "+", added.length - before);
}
writeFileSync(BANK, JSON.stringify([...bank, ...added].sort((a, b) => a[3] - b[3])));
console.log(added.length, "mats ajoutés,", bank.length + added.length, "problèmes");
