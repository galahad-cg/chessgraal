import { useEffect, useState } from "react";
import type { ReviewMove } from "../../lib/types";
import { dailyStatus, dailyStreak, loadDailyState, saveDailyState, syncDaily } from "../../lib/puzzleModes";
import { loadPuzzles, loadPuzzleState, puzzleToMove, withinMedals, type Puzzle } from "../../lib/puzzles";

/**
 * Problem of the day: drawn once a day, marked played as soon as it enters the log. Reread at the end of each session
 * (`busy` goes back to false), otherwise the status would stay the one from before the problem.
 */
export function useDailyPuzzle(busy: boolean) {
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null);
  const [state, setState] = useState(loadPuzzleState);
  const [daily, setDaily] = useState(loadDailyState);
  useEffect(() => { if (!busy) setState(loadPuzzleState()); }, [busy]);
  useEffect(() => {
    let cancelled = false;
    loadPuzzles().then((list) => { if (!cancelled) setPuzzles(list); }).catch(() => { /* Bank missing: the button stays greyed out. */ });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!puzzles || busy) return;
    const next = syncDaily(loadDailyState(), puzzles, state.rating, state.log, (id) => Boolean(state.entries[id]), new Date(), withinMedals(puzzles, state.themes));
    if (next) saveDailyState(next);
    setDaily(next);
  }, [puzzles, busy, state]);
  const puzzle = daily && puzzles ? puzzles.find((candidate) => candidate.id === daily.id) ?? null : null;
  const move: ReviewMove | null = puzzle ? puzzleToMove(puzzle) : null;
  return { move, rating: puzzle?.rating ?? null, status: daily ? dailyStatus(daily, state.log) : "todo", streak: dailyStreak(daily) };
}
