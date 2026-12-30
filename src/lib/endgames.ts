/**
 * Fundamental endgames (`scripts/build-endgames.mjs`): theory positions where a single plan holds the result. Each endgame is
 * played out to its end with Stockfish defending: every move must keep the goal (win: up to mate; draw: until the draw is on
 * the board or held for `ENDGAME_DRAW_MOVES` moves), with its own spaced reviews.
 * Pure logic, except for the file loading and the storage at the end of the module.
 */
import { Chess } from "chess.js";
import { getActiveLanguage } from "../i18n";
import { localizedFields } from "../i18n/labels";
import { scheduleNext, isDue, type AdaptiveEntry, type AttemptOutcome, type Difficulty } from "./adaptive";
import { latestMisses, REVIEW_SHARE, scatter } from "./missedExercises";
import { readStoredJson } from "./storageSafety";
import type { ReviewMove } from "./types";

export const ENDGAME_STORAGE_KEY = "chessgraal-endgames-v1";
export const ENDGAME_SESSION_SIZE = 6;
const MAX_LOG = 200;
/** A win is kept while the player stays at least this far ahead (the bank's own threshold for “win”), or has a mate. */
export const ENDGAME_WIN_CP = 300;
/** A draw is kept while the player is no further behind than this (a held draw seldom reads exactly 0 at exercise depth). */
export const ENDGAME_HOLD_CP = -150;
/** A draw drill is held once the player has played this many moves without giving the draw away. */
export const ENDGAME_DRAW_MOVES = 10;

/**
 * Does the player's move keep the endgame's goal? `mate` and `scoreCp`: the engine's evaluation after the move, from the
 * point of view of the side then to move (the defender), so mate ≤ 0 means the player mates.
 */
export function keepsEndgameGoal(goal: EndgameDrill["goal"], evaluation: { scoreCp: number; mate: number | null }): boolean {
  if (evaluation.mate !== null) return evaluation.mate <= 0;
  return -evaluation.scoreCp >= (goal === "win" ? ENDGAME_WIN_CP : ENDGAME_HOLD_CP);
}

/** Position key for threefold repetition: placement, side to move, castling, en passant (not the clocks). */
export const repetitionKey = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

export type EndgameDraw = "stalemate" | "material" | "repetition" | "fifty";
/** Why the game is drawn on the board, or null. `repetitions`: how many times the position has now occurred. */
export function endgameDrawReason(position: Chess, repetitions: number): EndgameDraw | null {
  if (position.isStalemate()) return "stalemate";
  if (position.isInsufficientMaterial()) return "material";
  if (repetitions >= 3) return "repetition";
  if (position.isDrawByFiftyMoves()) return "fifty";
  return null;
}

export type EndgameFamily = "pions" | "tours" | "pieces" | "mineures";
export const ENDGAME_FAMILIES: { id: EndgameFamily; label: string; intro: string }[] = ([
  { id: "pions", label: "Finales de pions", intro: "Roi et pion contre roi : cases clés et opposition, la base de toutes les finales." },
  { id: "tours", label: "Finales de tours", intro: "Les positions de Lucena et de Philidor : les finales les plus fréquentes en partie." },
  { id: "pieces", label: "Dame et fou contre pion", intro: "La dame contre un pion en 7e rangée et le fou qui défend contre un pion de tour : des finales où le moindre coup compte." },
  { id: "mineures", label: "Fous et cavaliers", intro: "Fou et cavalier contre le roi seul, fous de couleurs opposées, cavalier et pion : les finales de pièces légères." },
] as { id: EndgameFamily; label: string; intro: string }[]).map((family) => localizedFields(family, ["label", "intro"]));
export const ENDGAME_GOAL_LABELS: Record<"win" | "draw", string> = {
  get win() { return getActiveLanguage() === "fr" ? "Gagner" : "Win"; },
  get draw() { return getActiveLanguage() === "fr" ? "Annuler" : "Draw"; },
};

export type EndgameDrill = {
  id: string;
  family: EndgameFamily;
  goal: "win" | "draw";
  level: Difficulty;
  title: string;
  idea: string;
  fen: string;
  /** Stockfish line from the position (at least the first move). */
  pv: string[];
  /** Initial evaluation from the point of view of the side to move. */
  cp: number;
};

/** What the exercise keeps from the original endgame (read by `ExercisePanel` so as not to treat it as a game mistake). */
export type EndgameInfo = Pick<EndgameDrill, "id" | "family" | "goal" | "level" | "title" | "idea">;

export type EndgameLogEntry = { id: string; family: EndgameFamily; ok: boolean; at: string };
export type EndgameState = { version: 1; entries: Record<string, AdaptiveEntry>; log: EndgameLogEntry[] };

/* ------------------------------------------------------------------ loading and conversion */

let cache: Promise<EndgameDrill[]> | null = null;

/** Loads the bank on demand (separate file). */
export function loadEndgames(): Promise<EndgameDrill[]> {
  cache ??= import("../data/endgames.json").then((module) => (module.default as EndgameDrill[]).map((drill) => localizedFields(drill, ["title", "idea"])));
  return cache;
}

/** Playable exercise: the position as it is, the engine's best move as the solution. No “faulty” move exists. */
export function endgameToMove(drill: EndgameDrill): ReviewMove | null {
  try {
    const chess = new Chess(drill.fen);
    const uci = drill.pv[0];
    const first = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return {
      ply: 1,
      moveNumber: Number(drill.fen.split(" ")[5]) || 1,
      color: new Chess(drill.fen).turn(),
      san: first.san,
      uci: `endgame-${drill.id}`,
      fenBefore: drill.fen,
      fenAfter: drill.fen,
      evalBefore: drill.cp,
      evalBeforeMate: null,
      evalAfterForMover: 0,
      cpLoss: 0,
      classification: "blunder",
      bestUci: uci,
      bestSan: first.san,
      pv: drill.pv,
      tacticalMotifs: [],
      endgame: { id: drill.id, family: drill.family, goal: drill.goal, level: drill.level, title: drill.title, idea: drill.idea },
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ tracking and choice */

export function emptyEndgameState(): EndgameState {
  return { version: 1, entries: {}, log: [] };
}

export function recordEndgameResult(state: EndgameState, info: Pick<EndgameInfo, "id" | "family">, outcome: AttemptOutcome, now: number = Date.now()): EndgameState {
  const entries = { ...state.entries, [info.id]: scheduleNext(state.entries[info.id] ?? null, outcome, now) };
  const ok = outcome.ok && !outcome.solutionShown;
  const entry: EndgameLogEntry = { id: info.id, family: info.family, ok, at: new Date(now).toISOString() };
  return { version: 1, entries, log: [entry, ...state.log].slice(0, MAX_LOG) };
}

export type EndgameStatus = "new" | "due" | "solid";

/** “solid”: succeeded twice in a row and not yet due for review. */
export function endgameStatus(state: EndgameState, id: string, now: number): EndgameStatus {
  const entry = state.entries[id];
  if (!entry) return "new";
  return isDue(entry, now) || entry.streak < 2 ? "due" : "solid";
}

/** Learned: held twice in a row, even when its next review is due. */
export const endgameLearned = (state: EndgameState, id: string): boolean => (state.entries[id]?.streak ?? 0) >= 2;

export function dueEndgameCount(state: EndgameState, drills: EndgameDrill[], now: number): number {
  return drills.filter((drill) => endgameStatus(state, drill.id, now) === "due").length;
}

/** Session: the endgames missed last time, at random places; around them, the endgames to review first (the most overdue), then the new ones by increasing level, then the oldest. */
export function pickEndgames(
  all: EndgameDrill[],
  state: EndgameState,
  options: { family?: EndgameFamily | null; count?: number; now?: number; random?: () => number } = {},
): EndgameDrill[] {
  const { family = null, count = ENDGAME_SESSION_SIZE, now = Date.now(), random = Math.random } = options;
  const inFamily = family ? all.filter((drill) => drill.family === family) : all;
  const failed = latestMisses(inFamily, (drill) => state.entries[drill.id], Math.floor(count * REVIEW_SHARE));
  const pool = inFamily.filter((drill) => !failed.includes(drill));
  const due = pool
    .filter((drill) => state.entries[drill.id] && isDue(state.entries[drill.id], now))
    .sort((a, b) => Date.parse(state.entries[a.id].dueAt) - Date.parse(state.entries[b.id].dueAt));
  const fresh = pool.filter((drill) => !state.entries[drill.id]).sort((a, b) => a.level - b.level);
  const rest = pool
    .filter((drill) => state.entries[drill.id] && !isDue(state.entries[drill.id], now))
    .sort((a, b) => Date.parse(state.entries[a.id].lastAt) - Date.parse(state.entries[b.id].lastAt));
  return scatter(failed, [...due, ...fresh, ...rest].slice(0, count - failed.length), random);
}

/* ------------------------------------------------------------------ stockage */

/** Rereads the saved state; anything that does not have the right format is ignored (we do not guess). */
export function parseEndgameState(value: unknown): EndgameState {
  if (!value || typeof value !== "object") return emptyEndgameState();
  const data = value as Partial<EndgameState>;
  if (data.version !== 1) return emptyEndgameState();
  const entries = data.entries && typeof data.entries === "object" && !Array.isArray(data.entries) ? data.entries : {};
  const log = Array.isArray(data.log)
    ? data.log.filter((entry): entry is EndgameLogEntry => !!entry && typeof entry.id === "string" && typeof entry.ok === "boolean" && typeof entry.family === "string")
    : [];
  return { version: 1, entries: entries as Record<string, AdaptiveEntry>, log: log.slice(0, MAX_LOG) };
}

export function loadEndgameState(): EndgameState {
  try {
    return parseEndgameState(readStoredJson(ENDGAME_STORAGE_KEY, null));
  } catch {
    return emptyEndgameState();
  }
}

/** Records a result (reread, pure update, write) and returns the new state. */
export function recordEndgameAttempt(info: Pick<EndgameInfo, "id" | "family">, outcome: AttemptOutcome, now: number = Date.now()): EndgameState {
  const next = recordEndgameResult(loadEndgameState(), info, outcome, now);
  try {
    localStorage.setItem(ENDGAME_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The tracking of this session stays displayed if the storage is unavailable.
  }
  return next;
}
