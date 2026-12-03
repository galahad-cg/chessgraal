/**
 * Fundamental endgames (`scripts/build-endgames.mjs`): theory positions where a single plan holds the result. Each endgame is
 * an exercise judged by Stockfish like the others (the move must keep the win, or the draw), with its own spaced reviews.
 * Pure logic, except for the file loading and the storage at the end of the module.
 */
import { Chess } from "chess.js";
import { getActiveLanguage } from "../i18n";
import { localizedFields } from "../i18n/labels";
import { scheduleNext, isDue, type AdaptiveEntry, type AttemptOutcome, type Difficulty } from "./adaptive";
import { readStoredJson } from "./storageSafety";
import type { ReviewMove } from "./types";

export const ENDGAME_STORAGE_KEY = "chessgraal-endgames-v1";
export const ENDGAME_SESSION_SIZE = 6;
const MAX_LOG = 200;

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

/** Playable exercise: the position as it is, the engine's best move as the solution. No « faulty » move exists. */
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

/** « solid »: succeeded twice in a row and not yet due for review. */
export function endgameStatus(state: EndgameState, id: string, now: number): EndgameStatus {
  const entry = state.entries[id];
  if (!entry) return "new";
  return isDue(entry, now) || entry.streak < 2 ? "due" : "solid";
}

export function dueEndgameCount(state: EndgameState, drills: EndgameDrill[], now: number): number {
  return drills.filter((drill) => endgameStatus(state, drill.id, now) === "due").length;
}

/** Session: the endgames to review first (the most overdue), then the new ones by increasing level, then the oldest. */
export function pickEndgames(
  all: EndgameDrill[],
  state: EndgameState,
  options: { family?: EndgameFamily | null; count?: number; now?: number } = {},
): EndgameDrill[] {
  const { family = null, count = ENDGAME_SESSION_SIZE, now = Date.now() } = options;
  const pool = family ? all.filter((drill) => drill.family === family) : all;
  const due = pool
    .filter((drill) => state.entries[drill.id] && isDue(state.entries[drill.id], now))
    .sort((a, b) => Date.parse(state.entries[a.id].dueAt) - Date.parse(state.entries[b.id].dueAt));
  const fresh = pool.filter((drill) => !state.entries[drill.id]).sort((a, b) => a.level - b.level);
  const rest = pool
    .filter((drill) => state.entries[drill.id] && !isDue(state.entries[drill.id], now))
    .sort((a, b) => Date.parse(state.entries[a.id].lastAt) - Date.parse(state.entries[b.id].lastAt));
  return [...due, ...fresh, ...rest].slice(0, count);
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
