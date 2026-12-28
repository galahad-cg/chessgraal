import type { LibraryGame } from "./library";
import { movetextTokens } from "./pgnMoves";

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
  return movetextTokens(pgn).length;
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

/** out[i] = half-moves of games[i..]: lets the banner price what is left of a series without re-reading every game at each refresh. */
export function pliesFromEnd(games: LibraryGame[]): number[] {
  const out = new Array<number>(games.length + 1).fill(0);
  for (let i = games.length - 1; i >= 0; i -= 1) out[i] = out[i + 1] + countPlies(games[i].pgn);
  return out;
}

/**
 * What is left of a series, in milliseconds: the unfinished part of game `index` (fraction 0 to 1 done) and the games after it.
 * Priced from the speed measured on this device at that depth; `livePerPly` (read on the game in progress) stands in until one exists.
 */
export function remainingSeriesMs(fromEnd: number[], index: number, fraction: number, depth: number, livePerPly?: number | null): number | null {
  const perPly = load()[String(depth)] || livePerPly;
  if (!perPly || !Number.isFinite(perPly) || index < 0 || index >= fromEnd.length - 1) return null;
  const current = fromEnd[index] - fromEnd[index + 1];
  return (current * (1 - Math.min(1, Math.max(0, fraction))) + fromEnd[index + 1]) * perPly;
}

/** Speed read on the game in progress: null until enough of it is done for the figure to mean something. */
export function livePerPly(elapsedMs: number, fraction: number, plies: number): number | null {
  if (elapsedMs < 1500 || fraction < 0.05 || plies < 10) return null;
  return elapsedMs / (Math.min(1, fraction) * plies);
}

/** Half-moves of the typical game (40 moves) the Settings price a depth on. */
const TYPICAL_PLIES = 80;

/** Time a 40-move game takes on this device at this depth, in milliseconds, or null while none was analysed at it. */
export function typicalGameMs(depth: number): number | null {
  const perPly = load()[String(depth)];
  return perPly && Number.isFinite(perPly) ? perPly * TYPICAL_PLIES : null;
}

/** Estimated duration of a series in milliseconds, or null while this device has not analysed a game at this depth. */
export function estimateSeriesMs(games: LibraryGame[], depth: number): number | null {
  const perPly = load()[String(depth)];
  if (!perPly || !Number.isFinite(perPly)) return null;
  return games.reduce((total, game) => total + countPlies(game.pgn), 0) * perPly;
}
