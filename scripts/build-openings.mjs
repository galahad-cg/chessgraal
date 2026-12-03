// Generates src/data/openings.json from the files a.tsv … e.tsv of https://github.com/lichess-org/chess-openings (CC0).
// Usage : node scripts/build-openings.mjs <dossier contenant a.tsv … e.tsv>
// Key = position (first 4 FEN fields): a transposition finds the same opening. Value = « ECO|Name ».
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Chess } from "chess.js";

const dir = process.argv[2];
// Also writes src/data/openingLines.json: [eco, name, SAN moves separated by spaces] for each entry (opening learning).
const table = {};
const lines = [];
for (const file of ["a", "b", "c", "d", "e"]) {
  for (const line of readFileSync(join(dir, `${file}.tsv`), "utf8").split("\n").slice(1)) {
    const [eco, name, pgn] = line.split("\t");
    if (!pgn) continue;
    const chess = new Chess();
    chess.loadPgn(pgn);
    lines.push([eco, name, pgn.trim().replace(/\d+\.\s*/g, "").replace(/\s+/g, " ")]);
    table[chess.fen().split(" ").slice(0, 4).join(" ")] = `${eco}|${name}`;
  }
}
writeFileSync("src/data/openings.json", JSON.stringify(table));
writeFileSync("src/data/openingLines.json", JSON.stringify(lines));
console.log(Object.keys(table).length, "positions,", lines.length, "lignes");
