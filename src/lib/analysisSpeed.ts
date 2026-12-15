import type { LibraryGame } from "./library";

/** From this many games, a series asks for a confirmation before it starts. */
export const BULK_CONFIRM_FROM = 50;

const KEY = "chessgraal-analysis-speed-v1";

type Speeds = Record<string, number>;

function load(): Speeds {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

/** Number of half-moves written in a PGN (comments, variations, headers and move numbers left out). */
export function countPlies(pgn: string): number {
  const movetext = pgn
    .replace(/^\s*\[.*\]\s*$/gm, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/;[^\n]*/g, " ")
    .replace(/\$\d+/g, " ");
  let flat = movetext;
  for (let pass = 0; pass < 4; pass += 1) flat = flat.replace(/\([^()]*\)/g, " ");
  return flat
    .split(/\s+/)
    .filter((token) => token && !/^\d+\.+$/.test(token) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token))
    .map((token) => token.replace(/^\d+\.+/, ""))
    .filter(Boolean).length;
}

/**
 * Remembers how long a first analysis took per half-move on this device at this depth
 * (running average of the last ones): the only honest basis for a duration estimate.
 */
export function recordAnalysisSpeed(depth: number, elapsedMs: number, plies: number): void {
  if (plies < 10 || elapsedMs <= 0) return;
  try {
    const speeds = load();
    const sample = elapsedMs / plies;
    const previous = speeds[String(depth)];
    speeds[String(depth)] = previous ? previous * 0.7 + sample * 0.3 : sample;
    localStorage.setItem(KEY, JSON.stringify(speeds));
  } catch {
    // Storage full or blocked: no estimate next time, nothing else lost.
  }
}

/** Estimated duration of a series in milliseconds, or null while this device has not analysed a game at this depth. */
export function estimateSeriesMs(games: LibraryGame[], depth: number): number | null {
  const perPly = load()[String(depth)];
  if (!perPly || !Number.isFinite(perPly)) return null;
  return games.reduce((total, game) => total + countPlies(game.pgn), 0) * perPly;
}
