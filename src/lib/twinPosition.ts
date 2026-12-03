import { pickPuzzles, puzzleToMove, type Puzzle, type PuzzleState } from "./puzzles";
import { exerciseThemes, solvedThemes, type TacticThemeId } from "./tacticThemes";
import { positionKeyOf } from "./adaptive";
import type { ReviewMove } from "./types";

/** The motif the other position must take up: the first motif of the solution (the problem's first). */
export function twinMotif(move: ReviewMove): TacticThemeId | null {
  return solvedThemes(move)[0] ?? null;
}

/**
 * Another position with the same motif, to redo it right away while it is fresh.
 * First in the player's games (`own`, in order of preference), otherwise in the problem bank.
 * `exclude`: position keys (or problem identifiers) already offered, so as not to go back.
 */
export function twinPosition(
  move: ReviewMove,
  own: ReviewMove[],
  bank: Puzzle[] | null,
  state: PuzzleState,
  exclude: ReadonlySet<string> = new Set(),
  random: () => number = Math.random,
): ReviewMove | null {
  const motif = twinMotif(move);
  if (!motif) return null;
  const currentKey = positionKeyOf(move);
  const mine = own.find((candidate) =>
    !candidate.puzzle && !candidate.endgame && !candidate.repertoire
    && positionKeyOf(candidate) !== currentKey && !exclude.has(positionKeyOf(candidate))
    && exerciseThemes(candidate).includes(motif));
  if (mine) return mine;
  const pool = (bank ?? []).filter((puzzle) => puzzle.theme === motif && puzzle.id !== move.puzzle?.id && !exclude.has(puzzle.id));
  const [puzzle] = pickPuzzles(pool, state, { count: 1, random });
  return puzzle ? puzzleToMove(puzzle) : null;
}

/** Key to exclude next: the problem's identifier, otherwise the position key. */
export function twinKey(move: ReviewMove): string {
  return move.puzzle?.id ?? positionKeyOf(move);
}
