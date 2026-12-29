import type { ReviewMove, ReviewResult } from "./types";
import { readStoredJson } from "./storageSafety";
import type { StoredAnalysis } from "./analysisStore";
import { loadAnalyses, withKeptMatesReclassified } from "./analysisStore";
import { loadLibrary, type LibraryGame } from "./library";
import { resolvePlayerColor } from "./diagnostic";
import { FAILED_INTERVAL_DAYS, positionKeyOf, type AdaptiveEntry, type AdaptiveState } from "./adaptive";
import { DAY_MS } from "./numbers";

/**
 * Exercise queue of the Training centre: faulty positions of the analysed games, enriched with the history of
 * attempts and the adaptive state (spaced reviews). Shared with the navigation's “to review” badge.
 */

export const STORAGE_KEY = "chessgraal-coach-exercises-v1";

export type ExercisePlayers = { white: string; black: string; whiteElo?: string; blackElo?: string };

export type PracticeItem = {
  ply: number; classification: string; accepted: boolean; date: string;
  dueAt?: string; intervalDays?: number; move?: ReviewMove; gameLabel?: string; attempted?: boolean; players?: ExercisePlayers;
  /** Original analysis and PGN (in-memory references, never saved): captured pieces, last move, clocks. */
  sourceReview?: ReviewResult; sourcePgn?: string;
};
export type PracticeStats = { attempts: number; successes: number; themes: Record<string, number>; recent: PracticeItem[] };
export type TrainingData = { games: LibraryGame[]; analyses: StoredAnalysis[] };

export function readStats(): PracticeStats {
  try {
    const value = readStoredJson(STORAGE_KEY, {});
    if (!value || typeof value !== "object") throw new Error("invalid");
    const data = value as Partial<PracticeStats>;
    return { attempts: Number.isFinite(data.attempts) ? Number(data.attempts) : 0, successes: Number.isFinite(data.successes) ? Number(data.successes) : 0, themes: data.themes && typeof data.themes === "object" ? data.themes : {}, recent: Array.isArray(data.recent) ? data.recent.filter((item) => item && typeof item === "object") : [] };
  } catch { return { attempts: 0, successes: 0, themes: {}, recent: [] }; }
}
/** Records an exercise attempt (next review in 3 days if accepted, else the next day) and returns the updated history. */
export function recordPracticeAttempt(success: boolean, move: ReviewMove): PracticeStats {
  const old = readStats();
  const date = new Date().toISOString();
  const theme = move.classification;
  const intervalDays = success ? 3 : FAILED_INTERVAL_DAYS;
  const next: PracticeStats = {
    attempts: old.attempts + 1,
    successes: old.successes + (success ? 1 : 0),
    themes: { ...old.themes, [theme]: (old.themes[theme] ?? 0) + 1 },
    recent: [
      { ply: move.ply, classification: theme, accepted: success, date, intervalDays, dueAt: new Date(Date.now() + intervalDays * DAY_MS).toISOString(), move },
      ...old.recent,
    ].slice(0, 20),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, updatedAt: date }));
  } catch {
    // The exercise stays usable if the storage is unavailable.
  }
  return next;
}

export function readTrainingData(): TrainingData {
  return { games: loadLibrary(), analyses: loadAnalyses() };
}
export function gameMovesForTraining(
  review: ReviewResult,
  playerName: string,
  whiteFallback: string,
  blackFallback: string,
): ReviewMove[] {
  const ownColor = resolvePlayerColor(review.game.headers.White || whiteFallback, review.game.headers.Black || blackFallback, playerName);
  if (!ownColor) return [];

  return review.moves.filter((move) =>
    move.color === ownColor &&
      isTrainingFault(move) &&
      typeof move.fenBefore === "string" &&
      typeof move.uci === "string" &&
      Boolean(move.bestUci || move.pv?.[0]));
}

/** Move that deserves an exercise: inaccuracy, mistake, blunder or missed mate. */
function isTrainingFault(move: ReviewMove): boolean {
  return ["inaccuracy", "mistake", "blunder"].includes(move.classification) ||
    Boolean(move.tacticalMotifs?.some((motif) => motif.type === "missed-mate"));
}
export function positionKey(move: ReviewMove): string {
  return positionKeyOf(move);
}

/** Faulty positions of each game's latest analysis, the most serious first. */
export function buildAnalysisItems(trainingData: TrainingData, trainingPlayer: string): PracticeItem[] {
  const gamesById = new Map(trainingData.games.map((game) => [game.id, game]));
  const latestAnalysisByGame = new Map<string, StoredAnalysis>();
  for (const analysis of trainingData.analyses) {
    const current = latestAnalysisByGame.get(analysis.gameId);
    if (!current || Date.parse(analysis.createdAt) > Date.parse(current.createdAt)) {
      latestAnalysisByGame.set(analysis.gameId, analysis);
    }
  }
  const itemsByPosition = new Map<string, PracticeItem>();
  for (const analysis of latestAnalysisByGame.values()) {
    const game = gamesById.get(analysis.gameId);
    if (!game) continue;
    for (const move of gameMovesForTraining(analysis.review, trainingPlayer, game.white, game.black)) {
      const classification = move.tacticalMotifs?.some((motif) => motif.type === "missed-mate")
        ? "missed-mate"
        : move.classification;
      const item: PracticeItem = {
        ply: move.ply,
        classification,
        accepted: false,
        date: analysis.createdAt,
        dueAt: analysis.createdAt,
        move,
        gameLabel: `${game.white} - ${game.black}`,
        sourceReview: analysis.review,
        sourcePgn: game.pgn,
        players: {
          white: analysis.review.game.headers.White || game.white,
          black: analysis.review.game.headers.Black || game.black,
          whiteElo: analysis.review.game.headers.WhiteElo,
          blackElo: analysis.review.game.headers.BlackElo,
        },
      };
      const key = positionKey(move);
      const existing = itemsByPosition.get(key);
      if (!existing || Date.parse(item.date) > Date.parse(existing.date)) {
        itemsByPosition.set(key, item);
      }
    }
  }
  return [...itemsByPosition.values()].sort((first, second) => {
    const severity = (item: PracticeItem) =>
      item.classification === "missed-mate" ? 5 :
        (item.move?.evalBeforeMate && item.move.evalBeforeMate > 0) ? 4 :
          item.classification === "blunder" ? 3 :
            item.classification === "mistake" ? 2 : 1;
    return severity(second) - severity(first) ||
      (second.move?.cpLoss ?? 0) - (first.move?.cpLoss ?? 0);
  });
}

/** Full queue: positions from the analyses + positions already worked on, with the review due date up to date. */
export function buildLatestItems(analysisItems: PracticeItem[], stats: PracticeStats, adaptive: AdaptiveState): PracticeItem[] {
  const latestPractice = new Map<string, PracticeItem>();
  for (const item of stats.recent) {
    if (item.move && !latestPractice.has(positionKey(item.move))) {
      latestPractice.set(positionKey(item.move), item);
    }
  }
  const analysisKeys = new Set<string>();
  // The adaptive state (spaced reviews) takes precedence over the recent list, capped at 20 attempts.
  const withAdaptive = (item: PracticeItem): PracticeItem => {
    const entry: AdaptiveEntry | undefined = item.move ? adaptive.entries[positionKey(item.move)] : undefined;
    return entry
      ? { ...item, accepted: entry.lastOk, date: entry.lastAt, dueAt: entry.dueAt, intervalDays: entry.intervalDays, attempted: true }
      : item;
  };
  const sourcedItems = analysisItems.map((item) => {
    if (!item.move) return item;
    const key = positionKey(item.move);
    analysisKeys.add(key);
    const previous = latestPractice.get(key);
    return previous
      ? {
        ...item,
        accepted: previous.accepted,
        date: previous.date,
        dueAt: previous.dueAt,
        intervalDays: previous.intervalDays,
        attempted: true,
      }
      : item;
  }).map(withAdaptive);
  // Attempts recorded with the old verdict: a move that kept the forced mate is no longer an exercise.
  const previousOnly = [...latestPractice.entries()]
    .filter(([key, item]) => !analysisKeys.has(key) && (!item.move || isTrainingFault(withKeptMatesReclassified(item.move))))
    .map(([, item]) => withAdaptive({ ...item, attempted: true }));
  return [...sourcedItems, ...previousOnly];
}

/** False for a mate longer than `longest`, the length opened by the medal of the “Mate” theme (`longestMate`). */
export const withinMateLength = (item: PracticeItem, longest: number): boolean => (item.move?.evalBeforeMate ?? 0) <= longest;

/** Positions to work on now: never worked on or whose due date has been reached. */
export function dueItems(latestItems: PracticeItem[], now: number): PracticeItem[] {
  return latestItems.filter((item) => {
    if (!item.move || !item.dueAt) return Boolean(item.move);
    const dueAt = Date.parse(item.dueAt);
    return !Number.isFinite(dueAt) || dueAt <= now;
  });
}
