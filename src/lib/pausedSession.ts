import { readStoredJson } from "./storageSafety";
import type { ReviewMove } from "./types";

/** Interrupted training session (left or closed before the end), to resume where it stopped. */
export const PAUSED_SESSION_KEY = "chessgraal-paused-session-v1";

export type PausedSession = {
  /** Position keys (positionKey) of the session's exercises, in order. */
  keys: string[];
  /** Exercise in progress when it stopped. */
  index: number;
  /** Name of the flaw worked on, for a targeted session. */
  flaw: string | null;
  /** Theme or problem list the player picked, shown as the session's title. */
  name?: string;
  /** Places, among the exercises, of second tries saved by an earlier version, skipped on resume. Absent = none. */
  retries?: number[];
  /** Exercises already passed before the first of `keys` (session already resumed): the counter stays “n / initial total”. Absent = 0. */
  offset?: number;
  /** Start, identifier, score and duration already accumulated of the original session, so that the resume continues it instead of opening another. */
  startedAt?: string;
  id?: string;
  progress?: SessionProgress;
  seconds?: number;
};

export type SessionProgress = { attempts: number; successes: number; held: number; completed: number };

/** Interrupted workshop sessions, one for puzzles and one for endgames, apart from the session on your mistakes: none replaces another. Their exercises do not come from your games, so the moves are stored whole. */
export type WorkshopKind = "puzzle" | "endgame";
export const pausedWorkshopKey = (kind: WorkshopKind) => `chessgraal-paused-${kind}-v1`;

export type PausedWorkshop = Omit<PausedSession, "keys" | "flaw"> & { kind: WorkshopKind; moves: ReviewMove[] };

/** What a launch button asks for: the name of its session (theme, family, weak point), or its only exercise (position). */
export type SessionAsked = { name?: string | null; flaw?: string | null; only?: string };

/** The paused session is the one this launch button started: it is resumed, not replaced. */
export function isPausedSession(paused: PausedSession | PausedWorkshop, { name, flaw, only }: SessionAsked): boolean {
  if ((paused.name ?? null) !== (name ?? null) || (("flaw" in paused && paused.flaw) || null) !== (flaw ?? null)) return false;
  if (name || flaw) return true;
  // Without a name, a single exercise is not the mixed session, nor another exercise.
  const exercises = "moves" in paused ? paused.moves.map((move) => move.fenBefore) : paused.keys;
  const single = (paused.offset ?? 0) + exercises.length === 1;
  return only ? single && exercises[0] === only : !single || !("moves" in paused);
}

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

const places = (value: unknown): { retries?: number[] } => {
  const retries = Array.isArray(value) ? value.filter((place): place is number => Number.isInteger(place) && place >= 0) : [];
  return retries.length ? { retries } : {};
};

/** Rereads the interrupted session; absent storage or an unexpected format gives none. */
export function loadPausedSession(): PausedSession | null {
  const raw = readStoredJson(PAUSED_SESSION_KEY, null) as Partial<PausedSession> | null;
  if (!raw || !Array.isArray(raw.keys) || !raw.keys.every((key) => typeof key === "string")) return null;
  const index = typeof raw.index === "number" && Number.isInteger(raw.index) && raw.index >= 0 ? raw.index : 0;
  if (index >= raw.keys.length) return null;
  const session: PausedSession = { keys: raw.keys, index, flaw: typeof raw.flaw === "string" ? raw.flaw : null, offset: count(raw.offset), ...places(raw.retries) };
  if (typeof raw.name === "string") session.name = raw.name;
  if (typeof raw.startedAt === "string" && Number.isFinite(Date.parse(raw.startedAt)) && typeof raw.id === "string") {
    const progress: Partial<SessionProgress> = raw.progress ?? {};
    session.startedAt = raw.startedAt;
    session.id = raw.id;
    session.progress = { attempts: count(progress.attempts), successes: count(progress.successes), held: count(progress.held), completed: count(progress.completed) };
    session.seconds = count(raw.seconds);
  }
  return session;
}

/** Rereads an interrupted workshop session; absent storage or an unexpected format gives none. */
export function loadPausedWorkshop(kind: WorkshopKind): PausedWorkshop | null {
  const raw = readStoredJson(pausedWorkshopKey(kind), null) as Partial<PausedWorkshop> | null;
  if (!raw || raw.kind !== kind || !Array.isArray(raw.moves) || !raw.moves.every((move) => typeof move?.fenBefore === "string")) return null;
  const index = count(raw.index);
  if (index >= raw.moves.length || typeof raw.startedAt !== "string" || typeof raw.id !== "string") return null;
  const progress: Partial<SessionProgress> = raw.progress ?? {};
  return { kind: raw.kind, ...(typeof raw.name === "string" ? { name: raw.name } : {}), moves: raw.moves, ...places(raw.retries), index, offset: count(raw.offset), startedAt: raw.startedAt, id: raw.id, seconds: count(raw.seconds), progress: { attempts: count(progress.attempts), successes: count(progress.successes), held: count(progress.held), completed: count(progress.completed) } };
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota or unavailable storage: the session simply cannot be resumed.
  }
}

function erase(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to erase if the storage is unavailable.
  }
}

export const savePausedSession = (session: PausedSession): void => write(PAUSED_SESSION_KEY, session);
export const clearPausedSession = (): void => erase(PAUSED_SESSION_KEY);
export const savePausedWorkshop = (session: PausedWorkshop): void => write(pausedWorkshopKey(session.kind), session);
export const clearPausedWorkshop = (kind: WorkshopKind): void => erase(pausedWorkshopKey(kind));
