import type { ThreatKind } from "./hints";
import { L } from "./hints/core";
import { readStoredJson } from "./storageSafety";
import type { TacticThemeId } from "./tacticThemes";

/** Storage key for the answers to Galahad's questions: “What does the opponent want?” per type of position, then the other habits. */
export const THREAT_READING_KEY = "chessgraal-threat-reading-v1";

/** The other thinking habits: “Do you see a tactical signal?” (“weakness”), “What does the opponent reply?” (after a refused move), “What is the tactical theme?”, “Your checks and captures?”. */
export type HabitKind = "weakness" | "refutation" | "why" | "predict" | "candidates" | "visualize";
export type AnswerKind = ThreatKind | HabitKind;
export type ThreatTally = { right: number; total: number };
export type ThreatTallies = Record<ThreatKind, ThreatTally>;
/** `signal`: for “Do you see a tactical signal?”, the one there was to find. */
export type ThreatAnswer = { kind: AnswerKind; correct: boolean; at: number; signal?: TacticThemeId };
/** `log` keeps the latest dated answers, from the oldest to the most recent; the totals are never truncated. */
export type ThreatReading = ThreatTallies & Record<HabitKind, ThreatTally> & { log: ThreatAnswer[] };
export type ThreatTrend = { window: number; recent: number; previous: number; direction: "better" | "stable" | "worse"; series: number[] };
/** A session's answers to a habit, and the rate from before (null without enough answers to compare). */
export type HabitSession = { habit: Habit; right: number; total: number; usual: number | null; direction: ThreatTrend["direction"] | null };

export const THREAT_KINDS: ThreatKind[] = ["mate", "capture", "calm"];
export const HABIT_KINDS: HabitKind[] = ["weakness", "refutation", "why", "predict", "candidates", "visualize"];
const ANSWER_KINDS: AnswerKind[] = [...THREAT_KINDS, ...HABIT_KINDS];
/** One habit per question; threat reading groups its three types of position. */
export const HABITS = { threat: THREAT_KINDS, weakness: ["weakness"], refutation: ["refutation"], why: ["why"], predict: ["predict"], candidates: ["candidates"], visualize: ["visualize"] } as const satisfies Record<string, readonly AnswerKind[]>;
export type Habit = keyof typeof HABITS;
/** Below this, a rate says nothing yet. */
const MIN_ANSWERS = 5;
const WEAK_RATE = 0.7;
/** A missed signal counts as regained after this many right answers in a row. */
const SIGNAL_REGAINED = 2;
const LOG_LIMIT = 200;
const TREND_WINDOW = 20;
const TREND_MIN_WINDOW = 10;
/** Difference in percentage points below which the reading is judged stable. */
const TREND_MARGIN = 10;

const ADVICE: Record<AnswerKind, string> = {
  mate: "Des mats en un t’échappent : avant de jouer, regarde d’abord les échecs de l’adversaire.",
  capture: "Des prises gagnantes t’échappent : compte les attaquants et les défenseurs de tes pièces attaquées.",
  calm: "Tu vois des menaces qui n’existent pas : une pièce attaquée mais bien défendue ne risque rien.",
  weakness: "Les signaux tactiques t’échappent : avant de calculer, cherche chez lui pièce en prise, roi exposé, fourchette, clouage et défenseur surchargé.",
  refutation: "Sa réponse à ton coup t’échappe : avant de valider, regarde ses échecs et ses prises.",
  why: "Tu trouves le coup sans toujours nommer le motif : demande-toi quelle pièce travaille et contre quoi.",
  predict: "Ses coups dans les lignes te surprennent : à sa place, regarde d’abord tes échecs, tes prises et tes menaces.",
  candidates: "Des coups forcés t’échappent : avant de jouer, passe en revue tous tes échecs et toutes tes prises.",
  visualize: "Tu perds le fil après ton coup : calcule sa meilleure réponse et ton coup suivant avant de toucher les pièces.",
};

function count(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
}

function isAnswer(value: unknown): value is ThreatAnswer {
  const answer = value as Partial<ThreatAnswer> | null;
  return ANSWER_KINDS.includes(answer?.kind as AnswerKind) && typeof answer?.correct === "boolean" && typeof answer?.at === "number";
}

/** Rereads the saved answers; missing storage or an unexpected format counts as zero. */
export function loadThreatReading(): ThreatReading {
  const raw = readStoredJson(THREAT_READING_KEY, null) as (Partial<Record<AnswerKind, Partial<ThreatTally>>> & { log?: unknown }) | null;
  const tally = (kind: AnswerKind): ThreatTally => {
    const total = count(raw?.[kind]?.total);
    return { right: Math.min(count(raw?.[kind]?.right), total), total };
  };
  const log = Array.isArray(raw?.log) ? raw.log.filter(isAnswer) : [];
  return { mate: tally("mate"), capture: tally("capture"), calm: tally("calm"), weakness: tally("weakness"), refutation: tally("refutation"), why: tally("why"), predict: tally("predict"), candidates: tally("candidates"), visualize: tally("visualize"), log };
}

export function recordThreatAnswer(kind: AnswerKind, correct: boolean, now: number = Date.now(), signal?: TacticThemeId | null) {
  const reading = loadThreatReading();
  const tally = reading[kind];
  const next = {
    ...reading,
    [kind]: { right: tally.right + (correct ? 1 : 0), total: tally.total + 1 },
    log: [...reading.log, { kind, correct, at: now, ...(signal ? { signal } : {}) }].slice(-LOG_LIMIT),
  };
  try {
    localStorage.setItem(THREAT_READING_KEY, JSON.stringify(next));
  } catch {
    // Quota or storage unavailable: the answer is simply not counted.
  }
}

/** The least successful question, only if it has enough answers and a low rate. */
export function weakestAnswer(reading: ThreatTallies & Partial<Record<HabitKind, ThreatTally>>): AnswerKind | null {
  const rate = (kind: AnswerKind) => reading[kind]!.right / reading[kind]!.total;
  return ANSWER_KINDS
    // The “follow-up as arrows” step was removed: a stored tally for it must not steer the training.
    .filter((kind) => kind !== "visualize" && reading[kind])
    .filter((kind) => reading[kind]!.total >= MIN_ANSWERS && rate(kind) < WEAK_RATE)
    .sort((first, second) => rate(first) - rate(second))[0] ?? null;
}

/** The tactical signals missed and not yet regained: the sessions bring back positions that show them. */
export function missedSignals(log: ThreatAnswer[]): Set<TacticThemeId> {
  // Right answers still owed, per signal.
  const owed = new Map<TacticThemeId, number>();
  for (const { signal, correct } of log) {
    if (!signal) continue;
    if (!correct) owed.set(signal, SIGNAL_REGAINED);
    else if (owed.has(signal)) owed.set(signal, owed.get(signal)! - 1);
  }
  return new Set([...owed].filter(([, left]) => left > 0).map(([signal]) => signal));
}

/** Advice on the least successful question. */
export function threatAdvice(reading: ThreatTallies & Partial<Record<HabitKind, ThreatTally>>): string | null {
  const weakest = weakestAnswer(reading);
  return weakest ? ADVICE[weakest] : null;
}

function successRate(answers: ThreatAnswer[]): number {
  return Math.round(answers.filter((answer) => answer.correct).length / answers.length * 100);
}

/** Per habit, the answers given since `since` (the session's start) compared with the rate of the earlier answers. */
export function sessionHabits(log: ThreatAnswer[], since: number): HabitSession[] {
  return (Object.keys(HABITS) as Habit[]).flatMap((habit) => {
    const own = log.filter((answer) => (HABITS[habit] as readonly AnswerKind[]).includes(answer.kind));
    const current = own.filter((answer) => answer.at >= since);
    if (!current.length) return [];
    const before = own.filter((answer) => answer.at < since);
    const usual = before.length >= MIN_ANSWERS ? successRate(before) : null;
    const rate = successRate(current);
    const direction = usual === null ? null : rate - usual >= TREND_MARGIN ? "better" : usual - rate >= TREND_MARGIN ? "worse" : "stable";
    return [{ habit, right: current.filter((answer) => answer.correct).length, total: current.length, usual, direction }];
  });
}

const SESSION_BETTER: Record<Habit, () => string> = {
  threat: () => L("Tu as mieux lu ses menaces que d’habitude.", "You read their threats better than usual."),
  weakness: () => L("Tu as mieux repéré les signaux tactiques que d’habitude.", "You spotted the tactical signals better than usual."),
  refutation: () => L("Tu as mieux vu ses réponses à tes coups que d’habitude.", "You saw their replies to your moves better than usual."),
  why: () => L("Tu as mieux nommé les motifs que d’habitude.", "You named the motifs better than usual."),
  predict: () => L("Tu as mieux deviné ses coups dans les lignes que d’habitude.", "You guessed their moves in the lines better than usual."),
  candidates: () => L("Tu as mieux vu tes échecs et tes prises que d’habitude.", "You saw your checks and captures better than usual."),
  visualize: () => L("Tu as mieux calculé la suite de tes coups que d’habitude.", "You worked out the follow-up of your moves better than usual."),
};
const SESSION_WORSE: Record<Habit, () => string> = {
  threat: () => L("Ses menaces t’ont échappé plus que d’habitude : avant de jouer, regarde d’abord ses échecs et ses prises.", "Their threats slipped past you more than usual: before moving, look at their checks and captures first."),
  weakness: () => L("Des signaux tactiques t’ont échappé plus que d’habitude : cherche pièce en prise, roi exposé, fourchette, clouage, défenseur surchargé.", "Tactical signals slipped past you more than usual: look for a hanging piece, an exposed king, a fork, a pin, an overloaded defender."),
  refutation: () => L("Ses réponses à tes coups t’ont échappé plus que d’habitude : avant de valider, regarde ses échecs et ses prises.", "Their replies to your moves slipped past you more than usual: before confirming, look at their checks and captures."),
  why: () => L("Les motifs ont été plus durs à nommer que d’habitude : demande-toi quelle pièce travaille et contre quoi.", "Motifs were harder to name than usual: ask yourself which piece is working and against what."),
  predict: () => L("Ses coups dans les lignes t’ont plus surpris que d’habitude : à sa place, regarde d’abord tes échecs, tes prises et tes menaces.", "Their moves in the lines surprised you more than usual: in their shoes, look at your checks, captures and threats first."),
  candidates: () => L("Des échecs et des prises t’ont échappé plus que d’habitude : avant de jouer, passe-les tous en revue.", "Checks and captures slipped past you more than usual: before moving, go through all of them."),
  visualize: () => L("Tu as plus perdu le fil après ton coup que d’habitude : calcule sa réponse et ton coup suivant avant de toucher les pièces.", "You lost the thread after your move more than usual: work out their reply and your next move before touching the pieces."),
};

/** A Galahad sentence about the session: the clearest progress compared with usual, otherwise the clearest decline; null if everything is stable. */
export function sessionHabitsComment(rows: HabitSession[]): string | null {
  const gap = (row: HabitSession) => Math.abs(Math.round(row.right / row.total * 100) - (row.usual ?? 0));
  const biggest = (direction: "better" | "worse") => rows.filter((row) => row.direction === direction).sort((first, second) => gap(second) - gap(first))[0];
  const better = biggest("better");
  if (better) return SESSION_BETTER[better.habit]();
  const worse = biggest("worse");
  return worse ? SESSION_WORSE[worse.habit]() : null;
}

/** Rate of correct answers of the latest answers against those before, over two equal windows; null if there are fewer than 20. */
export function threatTrend(log: ThreatAnswer[]): ThreatTrend | null {
  const window = Math.min(TREND_WINDOW, Math.floor(log.length / 2));
  if (window < TREND_MIN_WINDOW) return null;
  const recent = successRate(log.slice(-window));
  const previous = successRate(log.slice(-2 * window, -window));
  const direction = recent - previous >= TREND_MARGIN ? "better" : previous - recent >= TREND_MARGIN ? "worse" : "stable";
  // Curve in batches of 10 answers, starting from the most recent so that the last point is complete.
  const series: number[] = [];
  for (let end = log.length; end >= TREND_MIN_WINDOW; end -= TREND_MIN_WINDOW) series.unshift(successRate(log.slice(end - TREND_MIN_WINDOW, end)));
  return { window, recent, previous, direction, series };
}
