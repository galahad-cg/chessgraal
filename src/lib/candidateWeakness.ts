import { expectedScore } from "./accuracy";
import { classifyMove } from "./exploration";
import type { MoveClass } from "./types";

type ScoredLine = { pv: string[]; scoreCp: number; mate?: number | null };

/** Expected-score loss (% points) beyond which a line is a « Erreur » (or worse): see classifyMove. */
export const WEAK_LINE_LOSS = 8;

/**
 * Useless lines to offer: at least one « Erreur » against the best (loss > 8 points) AND worse than the move actually played.
 * The move played itself is always offered, even a faulty one (it is the one being explained); without it in the list, nothing is discarded.
 * The scores are all from the point of view of the side to move in the same position, so comparable with each other.
 */
export function weakCandidateLines(lines: ScoredLine[], playedUci: string | null | undefined): boolean[] {
  const score = (line: ScoredLine) => expectedScore(line.scoreCp, line.mate ?? null) * 100;
  const played = playedUci ? lines.find((line) => line.pv[0] === playedUci) : undefined;
  if (!played || !lines[0]) return lines.map(() => false);
  const best = score(lines[0]);
  return lines.map((line) => line !== played && best - score(line) > WEAK_LINE_LOSS && score(line) < score(played));
}

/** Ranking of each line against the best, with the same thresholds as the game's moves (line 1 is « Meilleur coup »). */
export function candidateLineClasses(lines: ScoredLine[]): MoveClass[] {
  if (!lines[0]) return [];
  const best = expectedScore(lines[0].scoreCp, lines[0].mate ?? null) * 100;
  return lines.map((line, index) => classifyMove(Math.max(0, best - expectedScore(line.scoreCp, line.mate ?? null) * 100), index === 0));
}
