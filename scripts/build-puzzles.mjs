// Generates src/data/puzzles.json from https://database.lichess.org/lichess_db_puzzle.csv.zst (CC0).
// Usage: node scripts/build-puzzles.mjs <lichess_db_puzzle.csv.zst> [puzzles per theme and per level, default 55]
// Output: [[id, fen, UCI moves, rating, Chessgraal theme], …]. The FEN is the one before the first move (the opponent's).
// Selection: popular, well-calibrated puzzles, at most 9 half-moves, a single main theme (the one we know how to name).
// Then: CHESSGRAAL_RELABEL=1 npx vitest run src/__tests__/puzzleThemes.test.ts (Lichess’s “defensiveMove” and “exposedKing” often say nothing of the solution).
import { closeSync, createReadStream, openSync, readSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createZstdDecompress } from "node:zlib";

const file = process.argv[2];
const perCell = Number(process.argv[3] ?? 55);
if (!file) throw new Error("Usage : node scripts/build-puzzles.mjs <lichess_db_puzzle.csv.zst> [n]");

/** Lichess themes → Chessgraal themes (order = priority when a puzzle has several). */
const THEME_MAP = [
  ["smotheredMate", "smothered"],
  ["backRankMate", "back-rank"],
  ["mate", "mate"],
  ["fork", "fork"],
  ["pin", "pin"],
  ["skewer", "skewer"],
  ["discoveredAttack", "discovered"],
  ["doubleCheck", "double-check"],
  ["intermezzo", "intermezzo"],
  ["trappedPiece", "trapped"],
  ["deflection", "deflection"],
  ["attraction", "attraction"],
  ["capturingDefender", "removal"],
  ["hangingPiece", "hanging"],
  ["promotion", "promotion"],
  ["defensiveMove", "defense"],
  ["exposedKing", "exposed-king"],
];
const BANDS = [0, 1000, 1400, 1800, 2200, 4000];
const MAX_PLIES = 9;

const cells = new Map();
const trim = (list) => list.sort((a, b) => b.score - a.score).slice(0, perCell * 4);

// Lichess's file starts with a “skippable” frame (magic 0x184D2A5x) that Node cannot read: we skip it.
const head = Buffer.alloc(8);
const fd = openSync(file, "r");
readSync(fd, head, 0, 8, 0);
closeSync(fd);
const skip = (head.readUInt32LE(0) & 0xfffffff0) >>> 0 === 0x184d2a50 ? 8 + head.readUInt32LE(4) : 0;
const decompressor = createZstdDecompress();
// Trailing bytes that Node does not recognise as a frame: the lines already read stay valid.
decompressor.on("error", (error) => { if (error.code !== "ZSTD_error_prefix_unknown") throw error; });
const lines = createInterface({ input: createReadStream(file, { start: skip }).pipe(decompressor), crlfDelay: Infinity });
let first = true;
let skipped = 0;
for await (const line of lines) {
  if (first) { first = false; continue; }
  const [id, fen, moves, rating, deviation, popularity, plays, themes] = line.split(",");
  if (!themes) { skipped += 1; continue; }
  if (Number(deviation) > 90 || Number(popularity) < 90 || Number(plays) < 500) continue;
  const solution = moves.split(" ");
  if (solution.length < 2 || solution.length > MAX_PLIES) continue;
  const names = new Set(themes.split(" "));
  const theme = THEME_MAP.find(([lichess]) => names.has(lichess))?.[1];
  if (!theme) continue;
  const band = BANDS.findIndex((low, index) => Number(rating) >= low && Number(rating) < BANDS[index + 1]);
  if (band < 0) continue;
  const cell = `${theme}:${band}`;
  const list = cells.get(cell) ?? [];
  list.push({ row: [id, fen, moves, Number(rating), theme], score: Number(popularity) * 1e6 + Number(plays) });
  cells.set(cell, list.length > perCell * 8 ? trim(list) : list);
}

const rows = [...cells.values()].flatMap((list) => trim(list).slice(0, perCell).map((entry) => entry.row));
rows.sort((a, b) => a[3] - b[3]);
writeFileSync("src/data/puzzles.json", JSON.stringify(rows));
console.log(rows.length, "problèmes,", cells.size, "cases thème × niveau,", skipped, "lignes incomplètes ignorées");
