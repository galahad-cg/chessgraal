/** Game phases and trends: overall evolution, accuracy curve and mistake themes. */
import type { ReviewMove } from "./types";
import { accuracyFromExpectedLosses, moveExpectedLoss } from "./accuracy";
import { PHASE_LABELS, PHASE_ORDER } from "./phases";
import { average, round1 } from "./numbers";
import type { PhaseStat, PlayerGameSample, Trend, WeaknessId, WindowStats } from "./diagnosticTypes";
import { gameMetrics, isError } from "./diagnosticMoves";
import { WEAKNESS_ORDER, countWeakness } from "./diagnosticWeaknesses";

/* ------------------------------------------------------------------ phases */

export function phaseStats(samples: PlayerGameSample[]): PhaseStat[] {
  return PHASE_ORDER.map((phase) => {
    const inPhase = samples.flatMap((sample) => sample.moves).filter((playerMove) => playerMove.phase === phase);
    return {
      phase,
      label: PHASE_LABELS[phase],
      moves: inPhase.length,
      errors: inPhase.filter(({ move }) => isError(move)).length,
      accuracy: inPhase.length ? accuracyFromExpectedLosses(inPhase.map(({ move }) => moveExpectedLoss(move))) : null,
    };
  });
}

/* ------------------------------------------------------------------ tendance */

function windowStats(samples: PlayerGameSample[]): WindowStats {
  const metrics = samples.map(gameMetrics);
  return {
    games: samples.length,
    severePerGame: round1(average(metrics.map((item) => item.severe))),
    blundersPerGame: round1(average(metrics.map((item) => item.blunders))),
    accuracy: round1(average(metrics.map((item) => item.accuracy))),
  };
}

/**
 * Compares the most recent games with the previous ones (windows of the same size, at most 5 games).
 * Returns null if there are fewer than 6 games: two windows of at least 3 games.
 * The time control and the strength of the opponents are not taken into account.
 */
export function computeTrend(samples: PlayerGameSample[]): Trend | null {
  if (samples.length < 6) return null;
  const ordered = [...samples].sort((first, second) => first.timestamp - second.timestamp);
  const windowSize = Math.min(5, Math.floor(ordered.length / 2));
  const recent = windowStats(ordered.slice(-windowSize));
  const previous = windowStats(ordered.slice(-2 * windowSize, -windowSize));
  const delta = recent.severePerGame - previous.severePerGame;
  return { windowSize, recent, previous, direction: delta <= -0.5 ? "better" : delta >= 0.5 ? "worse" : "stable" };
}

/** The player's move that cost the most expected score in the game, if it is at least an inaccuracy. */
export type WorstMove = { ply: number; moveNumber: number; color: "w" | "b"; san: string; classification: "inaccuracy" | "mistake" | "blunder"; missed: boolean };
export type AccuracyPoint = { gameId: string; label: string; timestamp: number; accuracy: number; average: number; worst: WorstMove | null };

function worstMove(sample: PlayerGameSample): WorstMove | null {
  let worst: ReviewMove | null = null;
  for (const { move } of sample.moves) {
    if (move.classification !== "inaccuracy" && move.classification !== "mistake" && move.classification !== "blunder") continue;
    if (!worst || moveExpectedLoss(move) > moveExpectedLoss(worst)) worst = move;
  }
  if (!worst) return null;
  const { ply, moveNumber, color, san, classification, missed } = worst;
  return { ply, moveNumber, color, san, classification: classification as WorstMove["classification"], missed: Boolean(missed) };
}
export type AccuracyTrend = { points: AccuracyPoint[]; windowSize: number; recent: number; previous: number; direction: "better" | "stable" | "worse" };

/** Games shown on the accuracy curve. */
export const ACCURACY_CHART_GAMES = 30;
/** Games of the moving average drawn on the curve. */
const ACCURACY_AVERAGE_GAMES = 5;
/** Games of each compared half: the accuracy of a single game varies too much for small windows. */
const ACCURACY_WINDOW_MAX = 10;

/** Square of the standard error of a mean. */
export function squaredError(values: number[], mean: number): number {
  return values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1) / values.length;
}

/**
 * Game-by-game accuracy, and comparison of the latest games with the previous ones. Needs at least 6 games.
 * We only conclude if the gap exceeds two standard errors: below that, it may come from game-to-game variations alone.
 */
export function computeAccuracyTrend(samples: PlayerGameSample[]): AccuracyTrend | null {
  if (samples.length < 6) return null;
  const ordered = [...samples].sort((first, second) => first.timestamp - second.timestamp);
  const scores = ordered.map((sample) => gameMetrics(sample).accuracy);
  const points = ordered.map((sample, index) => ({
    gameId: sample.gameId,
    label: sample.label,
    timestamp: sample.timestamp,
    accuracy: scores[index],
    average: round1(average(scores.slice(Math.max(0, index + 1 - ACCURACY_AVERAGE_GAMES), index + 1))),
    worst: worstMove(sample),
  }));
  const windowSize = Math.min(ACCURACY_WINDOW_MAX, Math.floor(ordered.length / 2));
  const recentScores = scores.slice(-windowSize);
  const previousScores = scores.slice(-2 * windowSize, -windowSize);
  const recent = average(recentScores);
  const previous = average(previousScores);
  const noise = 2 * Math.sqrt(squaredError(recentScores, recent) + squaredError(previousScores, previous));
  const delta = recent - previous;
  return {
    points: points.slice(-ACCURACY_CHART_GAMES),
    windowSize,
    recent: round1(recent),
    previous: round1(previous),
    direction: delta > noise ? "better" : delta < -noise ? "worse" : "stable",
  };
}

export type ThemeTrend = {
  id: WeaknessId;
  /** Occurrences per game, from the oldest to the most recent (last 20 games). */
  series: number[];
  recent: number;
  previous: number;
  direction: "better" | "stable" | "worse";
};

/** Variation threshold (occurrences per game) from which we talk about improvement or deterioration. */
export const THEME_TREND_DELTA = 0.25;

/**
 * Evolution of each mistake category: average per game over the latest games compared with the previous ones.
 * Needs at least 6 analysed games. Same reservations as `computeTrend` (time control and opponents ignored).
 */
export function computeThemeTrends(samples: PlayerGameSample[]): ThemeTrend[] | null {
  if (samples.length < 6) return null;
  const ordered = [...samples].sort((first, second) => first.timestamp - second.timestamp);
  const windowSize = Math.min(5, Math.floor(ordered.length / 2));
  const mean = (list: PlayerGameSample[], id: WeaknessId) => (list.length ? list.reduce((sum, sample) => sum + countWeakness(id, sample), 0) / list.length : 0);
  return WEAKNESS_ORDER.map((id) => {
    const recent = mean(ordered.slice(-windowSize), id);
    const previous = mean(ordered.slice(-2 * windowSize, -windowSize), id);
    const delta = recent - previous;
    return {
      id,
      series: ordered.slice(-20).map((sample) => countWeakness(id, sample)),
      recent,
      previous,
      direction: delta <= -THEME_TREND_DELTA ? "better" : delta >= THEME_TREND_DELTA ? "worse" : "stable",
    } satisfies ThemeTrend;
  });
}
