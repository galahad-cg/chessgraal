import type { TrainingData } from "../../lib/trainingQueue";

export const NO_DATA: TrainingData = { games: [], analyses: [] };

/** Rereads a state only if it changed: keeps the old reference so as not to rerun the calculations that depend on it. */
export function keepIfSame<T>(previous: T, next: T): T {
  try { return JSON.stringify(previous) === JSON.stringify(next) ? previous : next; } catch { return next; }
}
export function sameTrainingData(previous: TrainingData, next: TrainingData): boolean {
  return previous.analyses.length === next.analyses.length
    && previous.analyses.every((analysis, index) => analysis === next.analyses[index])
    && previous.games.length === next.games.length
    && previous.games.every((game, index) => {
      const other = next.games[index];
      return game.id === other.id && game.pgn === other.pgn && game.lastAnalysis === other.lastAnalysis && game.white === other.white && game.black === other.black && game.result === other.result && game.date === other.date;
    });
}
