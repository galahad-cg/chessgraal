import { readFileSync, writeFileSync } from "node:fs";
import { parsePgn } from "../lib/pgn";
import { detectTacticalMotifs } from "../lib/tactical";
import type { EngineEval } from "../lib/types";

/**
 * Tool for measuring the detectors' noise on real games (ignored by default).
 * MOTIF_PGN: multi-game PGN file or Chessgraal backup (.json). MOTIF_OUT: report (default motif-report.txt).
 * PowerShell : $env:MOTIF_PGN="C:\parties.pgn"; npx vitest run src/__tests__/motifReport.test.ts
 * One line per motif: game, move, type, FEN before the move.
 */
const file = process.env.MOTIF_PGN;
const PGN_SPLIT = /\r?\n\s*\r?\n(?=\[Event )/;

it.skipIf(!file)("rapport des motifs détectés", { timeout: 120000 }, () => {
  const text = readFileSync(file as string, "utf8");
  const games: string[] = (file as string).toLowerCase().endsWith(".json")
    ? (JSON.parse(JSON.parse(text).data["chessgraal-library"]) as { pgn: string }[]).map((game) => game.pgn)
    : text.split(PGN_SPLIT);
  const counts: Record<string, number> = {};
  const lines: string[] = [];
  let plies = 0;
  let parsed = 0;
  for (const pgn of games) {
    let game;
    try { game = parsePgn(pgn); } catch { continue; }
    parsed++;
    const label = `${game.headers.White ?? "?"}-${game.headers.Black ?? "?"}`;
    for (const move of game.moves) {
      plies++;
      const found = detectTacticalMotifs(move, { scoreCp: 0, mate: null, pv: [], depth: 1 } as EngineEval);
      for (const motif of found) {
        counts[motif.type] = (counts[motif.type] ?? 0) + 1;
        lines.push(`${label} | ${move.moveNumber}${move.color === "w" ? "." : "..."}${move.san} | ${motif.type} | ${move.fenBefore}`);
      }
    }
  }
  const summary = `${parsed} parties, ${plies} demi-coups\n` +
    Object.entries(counts).map(([type, n]) => `${type}: ${n} (${((n / Math.max(plies, 1)) * 100).toFixed(1)} % des coups)`).join("\n");
  writeFileSync(process.env.MOTIF_OUT ?? "motif-report.txt", `${summary}\n\n${lines.join("\n")}\n`);
  console.log(summary);
});
