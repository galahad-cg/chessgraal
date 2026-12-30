/**
 * Bundled bank of tactical puzzles (sample of the Lichess database, CC0: `scripts/build-puzzles.mjs`, then `add-lengths.mjs`), the player's rating
 * on these puzzles and choice of sessions. Pure logic, except the file loading and the storage at the end of the module.
 *
 * The rating is a simple Elo on the Lichess puzzle scale: a personal landmark, not a game rating.
 */
import { Chess } from "chess.js";
import { ASSISTED_HINT_LEVEL, HABIT_SHARE, scheduleNext, isDue, type AdaptiveEntry, type AttemptOutcome, type Difficulty } from "./adaptive";
import { latestMisses, REVIEW_SHARE, scatter, wasMissed } from "./missedExercises";
import type { TacticThemeId } from "./tacticThemes";
import { longestMate, longestTactic, medalAfter, parseThemeRatings, type MedalId, type ThemeRatings } from "./themeRatings";
import type { ReviewMove } from "./types";
import { readStoredJson } from "./storageSafety";

export const PUZZLE_STORAGE_KEY = "chessgraal-puzzles-v1";
export const PUZZLE_START_RATING = 1200;
export const PUZZLE_SESSION_SIZE = 10;
const MAX_LOG = 200;
const MAX_OPEN = 20;
const MAX_ENTRIES = 1500;

export type Puzzle = { id: string; fen: string; moves: string[]; rating: number; theme: TacticThemeId };
const MATE_THEMES: ReadonlySet<TacticThemeId> = new Set(["mate", "back-rank", "smothered"]);
/** Moves the player has to find. The first move of a puzzle is the opponent's. */
export const solutionLength = (puzzle: Pick<Puzzle, "moves">): number => Math.ceil((puzzle.moves.length - 1) / 2);
/** Same, only for a puzzle that ends in mate: null in the others. */
export const mateLength = (puzzle: Pick<Puzzle, "theme" | "moves">): number | null => (MATE_THEMES.has(puzzle.theme) ? solutionLength(puzzle) : null);
/** Longest solution asked in a theme at this medal. An exposed king takes checks in a row: that theme has nothing below three moves. */
function longestSolution(theme: TacticThemeId, medal: MedalId | null): number {
  if (MATE_THEMES.has(theme)) return longestMate(medal);
  return Math.max(theme === "exposed-king" ? 3 : 0, longestTactic(medal));
}
/** The bank without the solutions too long for the medal of their theme. */
export const withinMedals = (all: Puzzle[], themes: ThemeRatings): Puzzle[] =>
  all.filter((puzzle) => solutionLength(puzzle) <= longestSolution(puzzle.theme, themes[puzzle.theme]?.medal ?? null));

/** What the exercise keeps from the original puzzle (read by `ExercisePanel` so as not to treat it as a game mistake). */
export type PuzzleInfo = { id: string; rating: number; theme: TacticThemeId; setupUci: string };

export type PuzzleLogEntry = { id: string; theme: TacticThemeId; puzzleRating: number; ok: boolean; ratingAfter: number; at: string };
export type PuzzleState = {
  version: 1;
  rating: number;
  entries: Record<string, AdaptiveEntry>;
  log: PuzzleLogEntry[];
  /** Elo and medal of each theme, kept beyond the bounded log. */
  themes: ThemeRatings;
  /** Puzzles shown in a session and left unanswered, with the hints already seen: they come back first. */
  open?: OpenPuzzle[];
};
export type OpenPuzzle = { id: string; hints: number };

/* ------------------------------------------------------------------ loading and conversion */

let cache: Promise<Puzzle[]> | null = null;

/** Loads the bank on demand (separate file, absent from the application's first load). */
export function loadPuzzles(): Promise<Puzzle[]> {
  cache ??= import("../data/puzzles.json").then((module) =>
    (module.default as [string, string, string, number, TacticThemeId][]).map(([id, fen, moves, rating, theme]) => ({ id, fen, moves: moves.split(" "), rating, theme })),
  );
  return cache;
}

/** Difficulty level (1 to 3) of a puzzle from its rating. */
export function puzzleLevel(rating: number): Difficulty {
  return rating < 1200 ? 1 : rating < 1700 ? 2 : 3;
}

function playUci(chess: Chess, uci: string) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

/**
 * Playable exercise from a puzzle: the position is the one after the first move (the opponent's, shown as the
 * last move), the solution is the rest. No engine score is invented: only a mate announced by the theme carries a distance.
 */
export function puzzleToMove(puzzle: Puzzle): ReviewMove | null {
  try {
    const chess = new Chess(puzzle.fen);
    const [setupUci, ...solution] = puzzle.moves;
    if (!setupUci || solution.length === 0) return null;
    const setup = playUci(chess, setupUci);
    const fenBefore = chess.fen();
    const color = chess.turn();
    const first = playUci(new Chess(fenBefore), solution[0]);
    return {
      ply: 1,
      moveNumber: Number(fenBefore.split(" ")[5]) || 1,
      color,
      san: first.san,
      uci: `puzzle-${puzzle.id}`,
      fenBefore,
      fenAfter: fenBefore,
      evalBefore: 0,
      evalBeforeMate: mateLength(puzzle),
      evalAfterForMover: 0,
      cpLoss: 0,
      classification: "blunder",
      bestUci: solution[0],
      bestSan: first.san,
      pv: solution,
      ...(setup?.captured ? { exchangeSquare: setup.to } : {}),
      tacticalMotifs: [],
      puzzle: { id: puzzle.id, rating: puzzle.rating, theme: puzzle.theme, setupUci },
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ rating and choice */

export function emptyPuzzleState(): PuzzleState {
  return { version: 1, rating: PUZZLE_START_RATING, entries: {}, log: [], themes: {} };
}

/** Elo coefficient: large at the start, more stable afterwards. */
function kFactor(played: number): number {
  return played < 20 ? 40 : played < 60 ? 28 : 20;
}

/** Solved on the first try, with neither solution nor hint on screen: only this result raises the rating. */
export function isCleanSolve(outcome: AttemptOutcome): boolean {
  return outcome.ok && !outcome.solutionShown && outcome.hints < ASSISTED_HINT_LEVEL;
}

/** Part of a failure's loss taken from the rating when the puzzle is solved with a single hint. */
const ONE_HINT_LOSS = 0.5;

/** Solved on the first try with the first hint only, which goes straight to `ASSISTED_HINT_LEVEL`. */
function lossShare(outcome: AttemptOutcome): number {
  return outcome.ok && !outcome.solutionShown && outcome.hints === ASSISTED_HINT_LEVEL ? ONE_HINT_LOSS : 1;
}

/** New rating value after a puzzle (Elo: score 1 if solved cleanly, 0 otherwise). `share`: part of the change that is kept. */
export function nextRating(rating: number, puzzleRating: number, success: boolean, played: number, share = 1): number {
  const expected = 1 / (1 + 10 ** ((puzzleRating - rating) / 400));
  return Math.max(400, Math.round(rating + share * kFactor(played) * ((success ? 1 : 0) - expected)));
}

/** The theme's own Elo after a puzzle, on the same scale and with the same formula as the general one. */
function rateTheme(themes: ThemeRatings, theme: TacticThemeId, puzzleRating: number, ok: boolean, share = 1): ThemeRatings {
  const before = themes[theme] ?? { rating: PUZZLE_START_RATING, played: 0, medal: null };
  const rating = nextRating(before.rating, puzzleRating, ok, before.played, share);
  const played = before.played + 1;
  return { ...themes, [theme]: { rating, played, medal: medalAfter(before.medal, rating, played) } };
}

export function recordPuzzleResult(state: PuzzleState, puzzle: PuzzleInfo, outcome: AttemptOutcome, now: number = Date.now()): PuzzleState {
  const ok = isCleanSolve(outcome);
  // Missed earlier the same day, its answer still in mind: playing it again rates nothing, it only moves its review.
  const before = state.entries[puzzle.id];
  const rated = !(wasMissed(before) && !isDue(before, now));
  const share = lossShare(outcome);
  const rating = rated ? nextRating(state.rating, puzzle.rating, ok, state.log.length, share) : state.rating;
  const entries = { ...state.entries, [puzzle.id]: scheduleNext(before ?? null, outcome, now) };
  const ids = Object.keys(entries);
  if (ids.length > MAX_ENTRIES) {
    ids.sort((a, b) => Date.parse(entries[a].lastAt) - Date.parse(entries[b].lastAt)).slice(0, ids.length - MAX_ENTRIES).forEach((id) => delete entries[id]);
  }
  const entry: PuzzleLogEntry = { id: puzzle.id, theme: puzzle.theme, puzzleRating: puzzle.rating, ok, ratingAfter: rating, at: new Date(now).toISOString() };
  const open = state.open?.filter(({ id }) => id !== puzzle.id);
  return { version: 1, rating, entries, log: [entry, ...state.log].slice(0, MAX_LOG), themes: rated ? rateTheme(state.themes, puzzle.theme, puzzle.rating, ok, share) : state.themes, ...(open?.length ? { open } : {}) };
}

/** Puzzles already worked on whose review is due (failed ones first). */
export function duePuzzleCount(state: PuzzleState, now: number, all: Puzzle[]): number {
  // Counted from the bank: a puzzle since removed from it can no longer be reviewed.
  return withinMedals(all, state.themes).filter((puzzle) => state.entries[puzzle.id] && isDue(state.entries[puzzle.id], now)).length;
}

/** The few solutions longer than this are drawn along with it: on their own, the rarest would come most often. */
const longestDrawn = (theme: TacticThemeId) => (MATE_THEMES.has(theme) ? 7 : 5);

/**
 * Same list, where the places held by a theme are given out again by length: a mate in 3 comes three times as often as a mate in 1, a fork
 * in 4 moves twice as often as one in 2. Drawn place by place, so the order says nothing of the length; within a length, the closest to the level comes first.
 */
function longerFirst(sorted: { puzzle: Puzzle; distance: number }[], random: () => number): { puzzle: Puzzle; distance: number }[] {
  const waiting = new Map<TacticThemeId, Map<number, Puzzle[]>>();
  for (const { puzzle } of sorted) {
    const length = Math.min(solutionLength(puzzle), longestDrawn(puzzle.theme));
    const lengths = waiting.get(puzzle.theme) ?? new Map<number, Puzzle[]>();
    waiting.set(puzzle.theme, lengths.set(length, [...(lengths.get(length) ?? []), puzzle]));
  }
  return sorted.map((place) => {
    const left = [...waiting.get(place.puzzle.theme)!].filter(([, puzzles]) => puzzles.length);
    let ticket = random() * left.reduce((sum, [length]) => sum + length, 0);
    const [, puzzles] = left.find(([length]) => (ticket -= length) < 0) ?? left[left.length - 1];
    return { puzzle: puzzles.shift()!, distance: place.distance };
  });
}

/**
 * Session: the puzzles missed last time, at random places, then the reviews due (at most 40 % together), then new puzzles close to the player's rating, with a bit
 * of randomness so as not to replay always the same ones. `theme` limits the session to one motif; `missed`
 * gives up to half of the new places to the tactical signals the player missed in their own games. The solutions
 * are as long as the medal of their theme allows (`withinMedals`), the longer ones more often.
 */
export function pickPuzzles(
  all: Puzzle[],
  state: PuzzleState,
  options: { theme?: TacticThemeId | null; missed?: ReadonlySet<TacticThemeId>; count?: number; now?: number; random?: () => number } = {},
): Puzzle[] {
  const { theme = null, missed, count = PUZZLE_SESSION_SIZE, now = Date.now(), random = Math.random } = options;
  const allowed = withinMedals(all, state.themes);
  const pool = theme ? allowed.filter((puzzle) => puzzle.theme === theme) : allowed;
  // A session on one theme follows the level reached in that theme.
  const level = (theme && state.themes[theme]?.rating) || state.rating;
  // Left unanswered in an abandoned session: leaving is no way to skip a puzzle.
  const waiting = (state.open ?? []).flatMap(({ id }) => pool.find((puzzle) => puzzle.id === id) ?? []).slice(0, count);
  const waits = new Set(waiting.map((puzzle) => puzzle.id));
  const reviewPlaces = Math.min(Math.floor(count * REVIEW_SHARE), count - waiting.length);
  const failed = latestMisses(pool.filter((puzzle) => !waits.has(puzzle.id)), (puzzle) => state.entries[puzzle.id], reviewPlaces);
  const toReview = pool
    .filter((puzzle) => !waits.has(puzzle.id) && !failed.includes(puzzle) && state.entries[puzzle.id] && isDue(state.entries[puzzle.id], now))
    .sort((a, b) => Date.parse(state.entries[a.id].dueAt) - Date.parse(state.entries[b.id].dueAt))
    .slice(0, reviewPlaces - failed.length);
  const taken = new Set([...waiting, ...failed, ...toReview].map((puzzle) => puzzle.id));
  const unseen = longerFirst(pool
    .filter((puzzle) => !state.entries[puzzle.id] && !taken.has(puzzle.id))
    .map((puzzle) => ({ puzzle, distance: Math.abs(puzzle.rating - level) + random() * 150 }))
    .sort((a, b) => a.distance - b.distance), random);
  const slots = count - taken.size;
  const favoured = new Set(unseen.filter(({ puzzle }) => missed?.has(puzzle.theme)).slice(0, Math.round(slots * HABIT_SHARE)));
  // Closest first; shuffled when a motif is favoured, since a block of the same one would give the answers away.
  const fresh = [...favoured, ...unseen.filter((item) => !favoured.has(item))]
    .slice(0, slots)
    .map(({ puzzle, distance }) => ({ puzzle, order: favoured.size ? random() : distance }))
    .sort((a, b) => a.order - b.order)
    .map(({ puzzle }) => puzzle);
  // Bank exhausted on this theme: we fill in with puzzles already seen, the oldest first.
  const filler = fresh.length >= slots ? [] : pool
    .filter((puzzle) => state.entries[puzzle.id] && !taken.has(puzzle.id))
    .sort((a, b) => Date.parse(state.entries[a.id].lastAt) - Date.parse(state.entries[b.id].lastAt))
    .slice(0, slots - fresh.length);
  return scatter(failed, [...waiting, ...toReview, ...fresh, ...filler], random, Math.max(1, waiting.length));
}

/* ------------------------------------------------------------------ stockage */

/** Rereads the saved state; anything that does not have the right format is ignored (we do not guess). */
export function parsePuzzleState(value: unknown): PuzzleState {
  if (!value || typeof value !== "object") return emptyPuzzleState();
  const data = value as Partial<PuzzleState>;
  if (data.version !== 1 || !Number.isFinite(data.rating)) return emptyPuzzleState();
  const entries = data.entries && typeof data.entries === "object" && !Array.isArray(data.entries) ? data.entries : {};
  const log = Array.isArray(data.log)
    ? data.log.filter((entry): entry is PuzzleLogEntry => !!entry && typeof entry.id === "string" && typeof entry.ok === "boolean" && Number.isFinite(entry.puzzleRating) && typeof entry.theme === "string")
    : [];
  // Saved before the Elo per theme: rebuilt from the log, oldest puzzle first.
  const themes = parseThemeRatings(data.themes) ?? log.reduceRight<ThemeRatings>((rated, entry) => rateTheme(rated, entry.theme, entry.puzzleRating, entry.ok), {});
  const open = (Array.isArray(data.open) ? data.open : []).filter((item): item is OpenPuzzle => !!item && typeof item.id === "string" && Number.isFinite(item.hints)).slice(-MAX_OPEN);
  return { version: 1, rating: Number(data.rating), entries: entries as Record<string, AdaptiveEntry>, log: log.slice(0, MAX_LOG), themes, ...(open.length ? { open } : {}) };
}

export function loadPuzzleState(): PuzzleState {
  try {
    return parsePuzzleState(readStoredJson(PUZZLE_STORAGE_KEY, null));
  } catch {
    return emptyPuzzleState();
  }
}

/** Records a result (reread, pure update, write) and returns the new state. */
export function recordPuzzleAttempt(puzzle: PuzzleInfo, outcome: AttemptOutcome, now: number = Date.now()): PuzzleState {
  const next = recordPuzzleResult(loadPuzzleState(), puzzle, outcome, now);
  save(next);
  return next;
}

function save(state: PuzzleState) {
  try {
    localStorage.setItem(PUZZLE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // This session's rating stays displayed if the storage is unavailable.
  }
}

/** A puzzle has just been shown in a session: it stays open until it is answered. */
export function openPuzzle(id: string) {
  const state = loadPuzzleState();
  if (state.open?.some((item) => item.id === id)) return;
  save({ ...state, open: [...(state.open ?? []), { id, hints: 0 }].slice(-MAX_OPEN) });
}

/** Hints seen on an open puzzle, still counted when it comes back. */
export const seenPuzzleHints = (id: string): number => loadPuzzleState().open?.find((item) => item.id === id)?.hints ?? 0;
export function keepPuzzleHints(id: string, hints: number) {
  const state = loadPuzzleState();
  if (!state.open?.some((item) => item.id === id && item.hints < hints)) return;
  save({ ...state, open: state.open.map((item) => (item.id === id ? { ...item, hints } : item)) });
}
