import { readStoredJson } from "./storageSafety";

/** Interrupted training session (left or closed before the end), to resume where it stopped. */
export const PAUSED_SESSION_KEY = "chessgraal-paused-session-v1";

export type PausedSession = {
  /** Position keys (positionKey) of the session's exercises, in order. */
  keys: string[];
  /** Exercise in progress when it stopped. */
  index: number;
  /** Name of the flaw worked on, for a targeted session. */
  flaw: string | null;
  /** Exercises already passed before the first of `keys` (session already resumed): the counter stays « n / initial total ». Absent = 0. */
  offset?: number;
  /** Start, identifier, score and duration already accumulated of the original session, so that the resume continues it instead of opening another. */
  startedAt?: string;
  id?: string;
  progress?: SessionProgress;
  seconds?: number;
};

export type SessionProgress = { attempts: number; successes: number; held: number; completed: number };

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

/** Rereads the interrupted session; absent storage or an unexpected format gives none. */
export function loadPausedSession(): PausedSession | null {
  const raw = readStoredJson(PAUSED_SESSION_KEY, null) as Partial<PausedSession> | null;
  if (!raw || !Array.isArray(raw.keys) || !raw.keys.every((key) => typeof key === "string")) return null;
  const index = typeof raw.index === "number" && Number.isInteger(raw.index) && raw.index >= 0 ? raw.index : 0;
  if (index >= raw.keys.length) return null;
  const session: PausedSession = { keys: raw.keys, index, flaw: typeof raw.flaw === "string" ? raw.flaw : null, offset: count(raw.offset) };
  if (typeof raw.startedAt === "string" && Number.isFinite(Date.parse(raw.startedAt)) && typeof raw.id === "string") {
    const progress: Partial<SessionProgress> = raw.progress ?? {};
    session.startedAt = raw.startedAt;
    session.id = raw.id;
    session.progress = { attempts: count(progress.attempts), successes: count(progress.successes), held: count(progress.held), completed: count(progress.completed) };
    session.seconds = count(raw.seconds);
  }
  return session;
}

export function savePausedSession(session: PausedSession): void {
  try {
    localStorage.setItem(PAUSED_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Quota or unavailable storage: the session simply cannot be resumed.
  }
}

export function clearPausedSession(): void {
  try {
    localStorage.removeItem(PAUSED_SESSION_KEY);
  } catch {
    // Nothing to erase if the storage is unavailable.
  }
}
