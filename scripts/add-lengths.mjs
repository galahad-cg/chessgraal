// Tops up src/data/puzzles.json, so that every medal opens a solution length with enough puzzles; the puzzles already there stay.
// Usage: node scripts/add-lengths.mjs <lichess_db_puzzle.csv.zst> [puzzles per theme and per length, default 40]
import { readFileSync, writeFileSync } from "node:fs";
import { runnerImport } from "vite";
import { goodPuzzles } from "./lichess-puzzles.mjs";

const file = process.argv[2];
const perLength = Number(process.argv[3] ?? 40);
if (!file) throw new Error("Usage : node scripts/add-lengths.mjs <lichess_db_puzzle.csv.zst> [n]");
const BANK = "src/data/puzzles.json";
const MATE_THEMES = new Set(["mate", "back-rank", "smothered"]);
/** Lichess's tag often says nothing of the solution: their true theme is read from the moves, and gives the endgames too. */
const TO_LABEL = new Set(["defense", "exposed-king"]);
const LABELLED = new Set([...TO_LABEL, "endgame"]);
/** Candidates read per band: some do not show their theme, and few of those to label keep one of the three. */
const POOL = 300;
const { module: { showsTheme, themeOf } } = await runnerImport("./src/__tests__/puzzleLabels.ts", { configFile: false, logLevel: "error" });

const lengthOf = ([, , moves]) => moves.split(" ").length / 2;
/** Mates of every length; the other themes from 2 moves (3 for an exposed king) to 6, the last ones by half since they are drawn along with those in 5. */
function wanted(theme, length) {
  if (MATE_THEMES.has(theme)) return perLength;
  if (length < (theme === "exposed-king" ? 3 : 2) || length > 6) return 0;
  return length === 6 ? perLength / 2 : perLength;
}

const bank = JSON.parse(readFileSync(BANK, "utf8"));
const known = new Set(bank.map(([id]) => id));
const cellOf = (row) => `${row[4]} ${lengthOf(row)}`;
const byScore = (a, b) => b.score - a.score;
const cells = new Map(); // "theme length" → the candidates of each difficulty band
function keep(target, { row, band, score }, size) {
  const bands = target.get(cellOf(row)) ?? new Map();
  const list = [...(bands.get(band) ?? []), { row, band, score }];
  bands.set(band, list.length > size * 2 ? list.sort(byScore).slice(0, size) : list);
  target.set(cellOf(row), bands);
}
const toLabel = new Map();
for (const puzzle of goodPuzzles(file)) {
  if (known.has(puzzle.row[0])) continue;
  if (TO_LABEL.has(puzzle.row[4])) keep(toLabel, puzzle, POOL);
  else if (wanted(puzzle.row[4], lengthOf(puzzle.row))) keep(cells, puzzle, POOL);
}
for (const bands of toLabel.values()) for (const list of bands.values()) for (const { row, band, score } of list) {
  const theme = lengthOf(row) >= 2 && lengthOf(row) <= 6 ? themeOf(row) : null;
  if (LABELLED.has(theme) && wanted(theme, lengthOf(row))) keep(cells, { row: [...row.slice(0, 4), theme], band, score }, POOL);
}

const added = [];
for (const [cell, bands] of [...cells].sort()) {
  const [theme, length] = cell.split(" ");
  let missing = wanted(theme, Number(length)) - bank.filter((row) => cellOf(row) === cell).length;
  // One from each band in turn: a new length opens with easy ones too.
  const lists = [...bands].sort(([a], [b]) => a - b).map(([, list]) => list.sort(byScore));
  const before = added.length;
  while (missing > 0 && lists.some((list) => list.length)) {
    for (const list of lists) {
      while (missing > 0 && list.length) {
        const { row } = list.shift();
        if (!LABELLED.has(theme) && !showsTheme(row)) continue;
        added.push(row);
        missing -= 1;
        break;
      }
    }
  }
  if (added.length > before) console.log(cell, "+", added.length - before);
}
writeFileSync(BANK, JSON.stringify([...bank, ...added].sort((a, b) => a[3] - b[3])));
console.log(added.length, "problèmes ajoutés,", bank.length + added.length, "en tout");
