/**
 * Two ways to play the puzzle bank besides the sessions: the daily puzzle (the same all day, a streak of
 * consecutive days) and the time trial (3 minutes, increasing difficulty, ends at the third mistake). Pure logic, except the
 * storage at the end of the module. The time trial does not touch the rating: here one plays fast, not right.
 */
import { Chess } from "chess.js";
import { dayKey, streakOfDays } from "./dailyGoal";
import type { Puzzle, PuzzleLogEntry } from "./puzzles";
import { readStoredJson } from "./storageSafety";

export const DAILY_STORAGE_KEY = "chessgraal-puzzle-daily-v1";
export const TIMED_STORAGE_KEY = "chessgraal-puzzle-timed-v1";
export const TIMED_DURATION_MS = 3 * 60_000;
export const TIMED_MAX_ERRORS = 3;
/** Longest solution of the time trial, the opponent's first move included: a mate in 5 would eat the clock for one point. */
const TIMED_MAX_PLIES = 9;
const MAX_DAYS = 60;
const MAX_RUNS = 20;

/* ------------------------------------------------------------------ daily puzzle */

/** `day`: day of the chosen puzzle; `done`: days on which the daily puzzle was played. */
export type DailyState = { version: 1; day: string; id: string; done: string[] };
export type DailyStatus = "todo" | "solved" | "failed";

/** Stable fingerprint of a text (FNV-1a): the same day gives the same draw. */
export function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) value = Math.imul(value ^ text.charCodeAt(index), 0x01000193);
  return value >>> 0;
}

/**
 * Daily puzzle: a challenge, 200 to 400 points above the rating, not yet worked on, drawn from the date (the sessions
 * already play at the player's level). Off the ends of the bank, one of the puzzles closest to that target.
 */
export function pickDailyPuzzle(all: Puzzle[], rating: number, day: string, seen: (id: string) => boolean): Puzzle | null {
  const fresh = all.filter((puzzle) => !seen(puzzle.id));
  const challenge = fresh.filter((puzzle) => puzzle.rating >= rating + 200 && puzzle.rating <= rating + 400);
  const closest = () => [...(fresh.length ? fresh : all)].sort((a, b) => Math.abs(a.rating - rating - 300) - Math.abs(b.rating - rating - 300)).slice(0, 20);
  const pool = challenge.length ? challenge : closest();
  return pool.length ? pool[hash(day) % pool.length] : null;
}

/**
 * Up-to-date daily puzzle: the one already drawn today (the rating may move during the day, the puzzle does not change),
 * otherwise a new draw among `offered`; the day is marked as played as soon as it appears in the puzzle log.
 */
export function syncDaily(previous: DailyState | null, all: Puzzle[], rating: number, log: PuzzleLogEntry[], seen: (id: string) => boolean, now: Date = new Date(), offered: Puzzle[] = all): DailyState | null {
  const day = dayKey(now);
  const kept = previous?.day === day && all.some((puzzle) => puzzle.id === previous.id) ? previous.id : null;
  const id = kept ?? pickDailyPuzzle(offered, rating, day, seen)?.id;
  if (!id) return null;
  const done = previous?.done ?? [];
  const played = log.some((entry) => entry.id === id && dayKey(new Date(entry.at)) === day);
  return { version: 1, day, id, done: played && !done.includes(day) ? [day, ...done].slice(0, MAX_DAYS) : done };
}

/** Where the daily puzzle stands: not yet played, solved on the first try or failed (it then comes back for review). */
export function dailyStatus(daily: DailyState, log: PuzzleLogEntry[]): DailyStatus {
  const entry = log.find((item) => item.id === daily.id && dayKey(new Date(item.at)) === daily.day);
  return !entry ? "todo" : entry.ok ? "solved" : "failed";
}

export function dailyStreak(daily: DailyState | null, now: Date = new Date()): number {
  return daily ? streakOfDays(new Set(daily.done), now) : 0;
}

export function parseDailyState(value: unknown): DailyState | null {
  const data = value as Partial<DailyState> | null;
  if (!data || data.version !== 1 || typeof data.day !== "string" || typeof data.id !== "string") return null;
  const done = Array.isArray(data.done) ? data.done.filter((day): day is string => typeof day === "string").slice(0, MAX_DAYS) : [];
  return { version: 1, day: data.day, id: data.id, done };
}

export function loadDailyState(): DailyState | null {
  try {
    return parseDailyState(readStoredJson(DAILY_STORAGE_KEY, null));
  } catch {
    return null;
  }
}

export function saveDailyState(state: DailyState): void {
  try {
    localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Without storage, the day's draw is redone identically; only the streak is lost.
  }
}

/* ------------------------------------------------------------------ time trial */

export type TimedRun = { score: number; errors: number; at: string };
export type TimedState = { version: 1; best: number; runs: TimedRun[] };

/**
 * Sequence of puzzles of increasing difficulty: we start well below the rating (one must go fast), then each puzzle
 * aims a little higher. The one closest to the target is taken, with a bit of randomness to vary from one game to the next.
 */
export function timedSequence(all: Puzzle[], rating: number, random: () => number = Math.random, count = 60): Puzzle[] {
  const start = Math.max(600, rating - 500);
  const left = all.filter((puzzle) => puzzle.moves.length <= TIMED_MAX_PLIES);
  const sequence: Puzzle[] = [];
  for (let index = 0; index < count && left.length; index += 1) {
    const target = start + index * 40;
    let best = 0;
    let bestDistance = Infinity;
    left.forEach((puzzle, position) => {
      const distance = Math.abs(puzzle.rating - target) + random() * 120;
      if (distance < bestDistance) { bestDistance = distance; best = position; }
    });
    sequence.push(left.splice(best, 1)[0]);
  }
  return sequence;
}

export type TimedVerdict = "wrong" | "continue" | "solved";

/**
 * Move played `uci` at step `step` of the solution `pv` (the player plays the even moves): the expected move, or any move that mates
 * (a mate puzzle accepts another mate), moves forward; the puzzle is solved when the solution is exhausted or at mate.
 */
export function timedVerdict(fen: string, pv: string[], step: number, uci: string): TimedVerdict {
  let mates = false;
  try {
    const chess = new Chess(fen);
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    mates = chess.isCheckmate();
  } catch {
    return "wrong";
  }
  if (!mates && uci !== pv[step]) return "wrong";
  return mates || step + 2 >= pv.length ? "solved" : "continue";
}

export function recordTimedRun(state: TimedState, score: number, errors: number, now: number = Date.now()): TimedState {
  return { version: 1, best: Math.max(state.best, score), runs: [{ score, errors, at: new Date(now).toISOString() }, ...state.runs].slice(0, MAX_RUNS) };
}

export function parseTimedState(value: unknown): TimedState {
  const data = value as Partial<TimedState> | null;
  if (!data || data.version !== 1 || !Number.isFinite(data.best)) return { version: 1, best: 0, runs: [] };
  const runs = Array.isArray(data.runs) ? data.runs.filter((run): run is TimedRun => !!run && Number.isFinite(run.score) && typeof run.at === "string").slice(0, MAX_RUNS) : [];
  return { version: 1, best: Number(data.best), runs };
}

export function loadTimedState(): TimedState {
  try {
    return parseTimedState(readStoredJson(TIMED_STORAGE_KEY, null));
  } catch {
    return { version: 1, best: 0, runs: [] };
  }
}

/** Records a finished game and returns the new state (record included). */
export function saveTimedRun(score: number, errors: number, now: number = Date.now()): TimedState {
  const next = recordTimedRun(loadTimedState(), score, errors, now);
  try {
    localStorage.setItem(TIMED_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The score stays displayed on the end screen.
  }
  return next;
}
