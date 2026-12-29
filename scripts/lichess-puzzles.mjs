// Reads https://database.lichess.org/lichess_db_puzzle.csv.zst (CC0), shared by build-puzzles.mjs and add-lengths.mjs.
import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";

/** Lichess themes → Chessgraal themes (order = priority when a puzzle has several). */
export const THEME_MAP = [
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

/**
 * Lines of the file. It is a chain of frames, each announced by a 12-byte “skippable” one (magic 0x184D2A5x) giving its size:
 * Node's stream stops after the first, so each frame is read by itself.
 */
function* readLines(file) {
  const fd = openSync(file, "r");
  try {
    const { size } = fstatSync(fd);
    const header = Buffer.alloc(12);
    const decoder = new TextDecoder();
    let rest = "";
    for (let position = 0; position < size;) {
      readSync(fd, header, 0, 12, position);
      if ((header.readUInt32LE(0) & 0xfffffff0) >>> 0 !== 0x184d2a50 || header.readUInt32LE(4) !== 4) throw new Error(`Unexpected frame at byte ${position}`);
      const frame = Buffer.alloc(header.readUInt32LE(8));
      readSync(fd, frame, 0, frame.length, position + 12);
      position += 12 + frame.length;
      const lines = (rest + decoder.decode(zstdDecompressSync(frame), { stream: true })).split("\n");
      rest = lines.pop();
      yield* lines;
    }
    if (rest) yield rest;
  } finally {
    closeSync(fd);
  }
}

/** Popular, well-calibrated puzzles with a theme we know how to name: the bank's row, its difficulty band and a score (the best known first). */
export function* goodPuzzles(file) {
  for (const line of readLines(file)) {
    const [id, fen, moves, rating, deviation, popularity, plays, themes] = line.split(",");
    if (!themes || !(Number(deviation) <= 90 && Number(popularity) >= 90 && Number(plays) >= 500)) continue; // the header line too
    const names = new Set(themes.trim().split(" "));
    const theme = THEME_MAP.find(([lichess]) => names.has(lichess))?.[1];
    const band = BANDS.findIndex((low, index) => Number(rating) >= low && Number(rating) < BANDS[index + 1]);
    if (!theme || band < 0) continue;
    yield { row: [id, fen, moves, Number(rating), theme], plies: moves.split(" ").length, band, score: Number(popularity) * 1e6 + Number(plays) };
  }
}
