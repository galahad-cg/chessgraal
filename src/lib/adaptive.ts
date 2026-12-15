/**
 * Adaptive training (specification §5): review scheduling, the player's difficulty level and
 * selection of a session's exercises.
 *
 * “Pure” module: no localStorage, no chess.js, no engine. The rules are Chessgraal HEURISTICS, deliberately
 * cautious: a level never goes up after a single good answer, and an answer obtained with a lot of help
 * does not count as mastery.
 */
import { DAY_MS } from "./numbers";
import { L } from "./hints/core";

/* ------------------------------------------------------------------ constantes */

/** Review intervals (days) after 1, 2, 3… consecutive autonomous successes. */
export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;
/** Interval after a success obtained with help: the position is reviewed the very next day. */
export const ASSISTED_INTERVAL_DAYS = 1;
/** Hint level (0 to 3) from which a success is considered “helped”. */
export const ASSISTED_HINT_LEVEL = 2;
/** Minimum number of attempts at a level before judging mastery or difficulty. */
export const MIN_ATTEMPTS_PER_LEVEL = 5;
/** Window of recent attempts taken into account per level. */
export const LEVEL_WINDOW = 8;
/** Autonomous success rate to master a level, and below which it is judged too hard. */
export const MASTERY_RATE = 0.8;
export const STRUGGLE_RATE = 0.4;
/** Median thinking time (seconds) beyond which a success remains laborious. */
export const SLOW_MEDIAN_SECONDS = 45;
/** Maximum sizes of the data kept. */
export const MAX_LOG = 80;
export const MAX_ENTRIES = 500;
/** Split of a session: due reviews, then current / lower / upper level. */
export const REVIEW_SHARE = 0.4;
export const CURRENT_SHARE = 0.6;
export const LOWER_SHARE = 0.2;
/** Maximum share of each level group given to the positions that work on the least successful question. */
export const HABIT_SHARE = 0.5;
/** Positions examined per level when looking for the favoured ones (a few milliseconds each). */
const FLAG_SCAN_LIMIT = 50;
/** Reading the flags is capped in time too: on a slow phone, the draw falls back on chance rather than freezing the screen. */
const FLAG_SCAN_BUDGET_MS = 150;


/* ------------------------------------------------------------------ types */

export type Difficulty = 1 | 2 | 3;
export type HintLevel = 0 | 1 | 2 | 3;

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  get 1() { return L("Erreurs visibles", "Obvious mistakes"); },
  get 2() { return L("Erreurs à corriger", "Mistakes to fix"); },
  get 3() { return L("Choix à affiner", "Choices to refine"); },
};

export type AttemptOutcome = {
  ok: boolean;
  /** Last hint level displayed (0 = none). */
  hints: HintLevel;
  /** The solution was displayed before answering. */
  solutionShown: boolean;
  /** Thinking time before the move, in seconds (null if not measured). */
  seconds: number | null;
};

export type AdaptiveEntry = {
  streak: number;
  intervalDays: number;
  dueAt: string;
  attempts: number;
  successes: number;
  lapses: number;
  lastAt: string;
  lastOk: boolean;
  lastHints: HintLevel;
  lastSeconds: number | null;
};

export type AttemptLog = {
  key: string;
  level: Difficulty;
  ok: boolean;
  hints: HintLevel;
  solutionShown: boolean;
  seconds: number | null;
  at: string;
};

export type AdaptiveState = {
  version: 1;
  entries: Record<string, AdaptiveEntry>;
  /** Recent attempts, from the most recent to the oldest. */
  log: AttemptLog[];
};

export function emptyAdaptiveState(): AdaptiveState {
  return { version: 1, entries: {}, log: [] };
}

/* ------------------------------------------------------------------ difficulty of an exercise */

/**
 * Estimated difficulty of a position worked on, from the loss suffered in the game:
 * the more the mistake costs, the more visible it is (level 1); an inaccuracy requires choosing between good moves (level 3).
 */
export function difficultyOf(move: { classification: string; cpLoss?: number; missedMate?: boolean }): Difficulty {
  if (move.missedMate) return 1;
  switch (move.classification) {
    case "blunder":
      return (move.cpLoss ?? 0) >= 300 ? 1 : 2;
    case "mistake":
      return 2;
    default:
      return 3;
  }
}

/** Key of a training position (the same as the Training Center queue's). */
export function positionKeyOf(move: { fenBefore: string; uci: string }): string {
  return `${move.fenBefore}:${move.uci}`;
}

/* ------------------------------------------------------------------ planification */

function isAssisted(outcome: AttemptOutcome): boolean {
  return outcome.solutionShown || outcome.hints >= ASSISTED_HINT_LEVEL;
}

/**
 * Next review of a position.
 * - failure or displayed solution: back to zero, the position returns right away;
 * - helped success (hint 2 or 3): no progress, returns the next day;
 * - autonomous success: the streak grows and the interval lengthens (1, 3, 7, 14 then 30 days).
 */
export function scheduleNext(previous: AdaptiveEntry | null, outcome: AttemptOutcome, now: number): AdaptiveEntry {
  const base = previous ?? {
    streak: 0, intervalDays: 0, dueAt: new Date(now).toISOString(), attempts: 0, successes: 0, lapses: 0,
    lastAt: "", lastOk: false, lastHints: 0 as HintLevel, lastSeconds: null,
  };
  const failed = !outcome.ok || outcome.solutionShown;
  let streak = base.streak;
  let intervalDays: number;
  if (failed) {
    streak = 0;
    intervalDays = 0;
  } else if (isAssisted(outcome)) {
    intervalDays = ASSISTED_INTERVAL_DAYS;
  } else {
    streak += 1;
    intervalDays = REVIEW_INTERVALS_DAYS[Math.min(streak, REVIEW_INTERVALS_DAYS.length) - 1];
  }
  return {
    streak,
    intervalDays,
    dueAt: new Date(now + intervalDays * DAY_MS).toISOString(),
    attempts: base.attempts + 1,
    successes: base.successes + (outcome.ok && !outcome.solutionShown ? 1 : 0),
    lapses: base.lapses + (failed ? 1 : 0),
    lastAt: new Date(now).toISOString(),
    lastOk: outcome.ok && !outcome.solutionShown,
    lastHints: outcome.hints,
    lastSeconds: outcome.seconds,
  };
}

/** Adds an attempt to the state (without modifying it): update of the position and of the recent log. */
export function recordAttempt(
  state: AdaptiveState,
  key: string,
  level: Difficulty,
  outcome: AttemptOutcome,
  now: number = Date.now(),
): AdaptiveState {
  const entry = scheduleNext(state.entries[key] ?? null, outcome, now);
  const entries = { ...state.entries, [key]: entry };
  const keys = Object.keys(entries);
  if (keys.length > MAX_ENTRIES) {
    // The most anciently worked positions are forgotten first.
    keys
      .sort((first, second) => Date.parse(entries[first].lastAt) - Date.parse(entries[second].lastAt))
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((oldKey) => delete entries[oldKey]);
  }
  const log: AttemptLog[] = [
    { key, level, ok: outcome.ok, hints: outcome.hints, solutionShown: outcome.solutionShown, seconds: outcome.seconds, at: new Date(now).toISOString() },
    ...state.log,
  ].slice(0, MAX_LOG);
  return { version: 1, entries, log };
}

export function isDue(entry: Pick<AdaptiveEntry, "dueAt"> | null | undefined, now: number): boolean {
  if (!entry) return true;
  const dueAt = Date.parse(entry.dueAt);
  return !Number.isFinite(dueAt) || dueAt <= now;
}

/** Number of already-worked positions whose review is due. */
export function countDueReviews(state: Pick<AdaptiveState, "entries">, now: number): number {
  return Object.values(state.entries).filter((entry) => isDue(entry, now)).length;
}

/* ------------------------------------------------------------------ player level */

export type LevelStats = { attempts: number; autonomousRate: number | null; medianSeconds: number | null };
export type LevelAssessment = {
  level: Difficulty;
  perLevel: Record<Difficulty, LevelStats>;
  /** Readable explanations of the decision. */
  reasons: string[];
};

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function isAutonomousSuccess(item: AttemptLog): boolean {
  return item.ok && !item.solutionShown && item.hints < ASSISTED_HINT_LEVEL;
}

function statsForLevel(log: AttemptLog[], level: Difficulty): LevelStats {
  const recent = log.filter((item) => item.level === level).slice(0, LEVEL_WINDOW);
  const successes = recent.filter(isAutonomousSuccess);
  const times = successes.map((item) => item.seconds).filter((value): value is number => value !== null);
  return {
    attempts: recent.length,
    autonomousRate: recent.length ? successes.length / recent.length : null,
    medianSeconds: median(times),
  };
}

function isMastered(stats: LevelStats): boolean {
  return (
    stats.attempts >= MIN_ATTEMPTS_PER_LEVEL &&
    (stats.autonomousRate ?? 0) >= MASTERY_RATE &&
    (stats.medianSeconds === null || stats.medianSeconds <= SLOW_MEDIAN_SECONDS)
  );
}

/**
 * Starting level of the sessions (1 to 3) from the recent attempts (`log`, from the most recent to the oldest).
 * We go up a level only when the previous level is mastered (at least 5 attempts, 80% successes
 * without significant help, reasonable median thinking time); we go back down if the level reached is too hard
 * (less than 40% autonomous successes over at least 5 attempts).
 */
export function assessLevel(log: AttemptLog[]): LevelAssessment {
  const perLevel: Record<Difficulty, LevelStats> = { 1: statsForLevel(log, 1), 2: statsForLevel(log, 2), 3: statsForLevel(log, 3) };
  const reasons: string[] = [];
  let level: Difficulty = 1;

  for (const current of [1, 2] as const) {
    const stats = perLevel[current];
    if (isMastered(stats)) {
      level = (current + 1) as Difficulty;
      reasons.push(L(`Niveau ${current} maîtrisé : ${Math.round((stats.autonomousRate ?? 0) * 100)} % de réussites sans aide sur ${stats.attempts} tentatives.`, `Level ${current} mastered: ${Math.round((stats.autonomousRate ?? 0) * 100)}% of successes without help over ${stats.attempts} attempts.`));
    } else {
      if (stats.attempts < MIN_ATTEMPTS_PER_LEVEL) {
        reasons.push(L(`Niveau ${current} : ${stats.attempts} tentative(s) sur ${MIN_ATTEMPTS_PER_LEVEL} nécessaires avant de passer au suivant.`, `Level ${current}: ${stats.attempts} attempt(s) out of the ${MIN_ATTEMPTS_PER_LEVEL} needed before moving up.`));
      } else if ((stats.autonomousRate ?? 0) < MASTERY_RATE) {
        reasons.push(L(`Niveau ${current} : ${Math.round((stats.autonomousRate ?? 0) * 100)} % de réussites sans aide, il en faut ${Math.round(MASTERY_RATE * 100)} %.`, `Level ${current}: ${Math.round((stats.autonomousRate ?? 0) * 100)}% of successes without help, ${Math.round(MASTERY_RATE * 100)}% needed.`));
      } else {
        reasons.push(L(`Niveau ${current} : réussites correctes mais laborieuses (temps de réflexion médian ${Math.round(stats.medianSeconds ?? 0)} s).`, `Level ${current}: correct but laboured successes (median thinking time ${Math.round(stats.medianSeconds ?? 0)} s).`));
      }
      break;
    }
  }

  if (level > 1) {
    const stats = perLevel[level];
    if (stats.attempts >= MIN_ATTEMPTS_PER_LEVEL && (stats.autonomousRate ?? 1) < STRUGGLE_RATE) {
      level = (level - 1) as Difficulty;
      reasons.push(L(`Niveau ${level + 1} trop difficile pour l'instant (${Math.round((stats.autonomousRate ?? 0) * 100)} % de réussites sans aide) : retour au niveau ${level}.`, `Level ${level + 1} is too hard for now (${Math.round((stats.autonomousRate ?? 0) * 100)}% of successes without help): back to level ${level}.`));

    }
  }
  return { level, perLevel, reasons };
}

/* ------------------------------------------------------------------ session adaptative */

export type SessionCandidate = {
  key: string;
  difficulty: Difficulty;
  /** Position already worked on at least once. */
  attempted: boolean;
  /** Review due date (ISO), or null. */
  dueAt: string | null;
  /** Position that asks the question where the player fails the most (“Que répond l’adversaire ?”, etc.). */
  habit?: boolean;
  /** Position that shows a tactical signal the player missed: favoured before `habit`. */
  missed?: boolean;
};

export type SessionMix = { review: number; current: number; lower: number; higher: number };

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

/**
 * Chooses a session's exercises:
 * 1. first the already-worked positions whose review is due (at most 40% of the session, the most overdue
 *    first): this is the retention check;
 * 2. the rest at the current level (60%), lower level (20%) and upper level (20%), each group taking
 *    first, up to half of its places, the positions with a missed signal (`missed`), then those that work
 *    on the least successful question (`habit`), drawn at random among them;
 * 3. if a group lacks exercises, the others fill in by level proximity.
 * The session is ordered from easiest to hardest.
 */
export function buildAdaptiveSession<T extends SessionCandidate>(
  candidates: T[],
  level: Difficulty,
  now: number,
  size: number,
  random: () => number = Math.random,
): { picks: T[]; mix: SessionMix } {
  const total = Math.min(size, candidates.length);
  const dueReviews = candidates
    .filter((item) => item.attempted && isDue({ dueAt: item.dueAt ?? "" }, now))
    .sort((first, second) => Date.parse(first.dueAt ?? "") - Date.parse(second.dueAt ?? ""));
  const reviews = dueReviews.slice(0, Math.min(Math.ceil(total * REVIEW_SHARE), dueReviews.length));
  const taken = new Set(reviews.map((item) => item.key));
  const afterReviews = candidates.filter((item) => !taken.has(item.key));

  const remaining = afterReviews;

  const slots = total - reviews.length;
  const lowerLevel = Math.max(1, level - 1) as Difficulty;
  const higherLevel = Math.min(3, level + 1) as Difficulty;
  const lowerSlots = level > 1 ? Math.round(slots * LOWER_SHARE) : 0;
  const higherSlots = level < 3 ? Math.round(slots * (1 - CURRENT_SHARE - LOWER_SHARE)) : 0;
  const currentSlots = slots - lowerSlots - higherSlots;

  const byLevel = (target: Difficulty) => shuffle(remaining.filter((item) => item.difficulty === target), random);
  const pools = { current: byLevel(level), lower: byLevel(lowerLevel), higher: byLevel(higherLevel) };
  const mix: SessionMix = { review: reviews.length, current: 0, lower: 0, higher: 0 };
  const picks: T[] = [...reviews];

  const scanEnds = performance.now() + FLAG_SCAN_BUDGET_MS;
  const take = (group: keyof typeof pools, count: number) => {
    const quota = Math.round(count * HABIT_SHARE);
    const favoured: T[] = [];
    // The flags may be costly to compute: they are read only until the places are filled, on a limited draw.
    for (const flag of ["missed", "habit"] as const) {
      for (const item of pools[group].slice(0, FLAG_SCAN_LIMIT)) {
        if (favoured.length >= quota || performance.now() > scanEnds) break;
        if (!favoured.includes(item) && item[flag]) favoured.push(item);
      }
    }
    const chosen = [...favoured, ...pools[group].filter((item) => !favoured.includes(item))].slice(0, count);
    // Shuffled so the favoured ones do not always open their level.
    picks.push(...shuffle(chosen, random));
    mix[group] += chosen.length;
  };
  take("current", currentSlots);
  take("lower", lowerSlots);
  take("higher", higherSlots);

  // Top-up: the remaining places are filled by proximity to the current level.
  const pickedKeys = new Set(picks.map((item) => item.key));
  const filler = shuffle(remaining.filter((item) => !pickedKeys.has(item.key)), random).sort(
    (first, second) => Math.abs(first.difficulty - level) - Math.abs(second.difficulty - level),
  );
  for (const item of filler) {
    if (picks.length >= total) break;
    picks.push(item);
    if (item.difficulty === level) mix.current += 1;
    else if (item.difficulty < level) mix.lower += 1;
    else mix.higher += 1;
  }

  const ordered = [...picks].sort((first, second) => first.difficulty - second.difficulty);
  return { picks: ordered, mix };
}

/* ------------------------------------------------------------------ validated reading from storage */

const HINT_LEVELS = new Set([0, 1, 2, 3]);
const DIFFICULTIES = new Set([1, 2, 3]);

function isIso(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function parseEntry(value: unknown): AdaptiveEntry | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  const count = (field: unknown) => (typeof field === "number" && Number.isInteger(field) && field >= 0 ? field : null);
  const streak = count(data.streak);
  const attempts = count(data.attempts);
  const successes = count(data.successes);
  const lapses = count(data.lapses);
  if (streak === null || attempts === null || successes === null || lapses === null) return null;
  if (typeof data.intervalDays !== "number" || !Number.isFinite(data.intervalDays) || data.intervalDays < 0) return null;
  if (!isIso(data.dueAt) || !isIso(data.lastAt)) return null;
  if (!HINT_LEVELS.has(data.lastHints as number)) return null;
  const lastSeconds = typeof data.lastSeconds === "number" && Number.isFinite(data.lastSeconds) && data.lastSeconds >= 0 ? data.lastSeconds : null;
  return {
    streak, intervalDays: data.intervalDays, dueAt: data.dueAt, attempts, successes, lapses,
    lastAt: data.lastAt, lastOk: data.lastOk === true, lastHints: data.lastHints as HintLevel, lastSeconds,
  };
}

function parseLog(value: unknown): AttemptLog | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (typeof data.key !== "string" || !DIFFICULTIES.has(data.level as number) || !HINT_LEVELS.has(data.hints as number) || !isIso(data.at)) return null;
  const seconds = typeof data.seconds === "number" && Number.isFinite(data.seconds) && data.seconds >= 0 ? data.seconds : null;
  return {
    key: data.key, level: data.level as Difficulty, ok: data.ok === true, hints: data.hints as HintLevel,
    solutionShown: data.solutionShown === true, seconds, at: data.at,
  };
}

/** Rereads a saved state: invalid elements are discarded one by one, an unknown format gives an empty state. */
export function parseAdaptiveState(value: unknown): AdaptiveState {
  if (!value || typeof value !== "object") return emptyAdaptiveState();
  const data = value as { version?: unknown; entries?: unknown; log?: unknown };
  if (data.version !== 1) return emptyAdaptiveState();
  const entries: Record<string, AdaptiveEntry> = {};
  if (data.entries && typeof data.entries === "object" && !Array.isArray(data.entries)) {
    for (const [key, raw] of Object.entries(data.entries)) {
      const entry = parseEntry(raw);
      if (entry) entries[key] = entry;
    }
  }
  const log = Array.isArray(data.log) ? data.log.map(parseLog).filter((item): item is AttemptLog => item !== null).slice(0, MAX_LOG) : [];
  return { version: 1, entries, log };
}
