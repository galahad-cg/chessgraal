import {
  emptyAdaptiveState,
  parseAdaptiveState,
  recordAttempt,
  type AdaptiveState,
  type AttemptOutcome,
  type Difficulty,
} from "./adaptive";
import { readStoredJson } from "./storageSafety";

/** Storage key of the adaptive state (spaced reviews per position, log of recent attempts). */
export const ADAPTIVE_STORAGE_KEY = "chessgraal-adaptive-v1";

/** Rereads the saved state; missing, unreadable or unexpectedly formatted storage gives an empty state. */
export function loadAdaptive(): AdaptiveState {
  try {
    const raw = readStoredJson(ADAPTIVE_STORAGE_KEY, null);
    return raw ? parseAdaptiveState(raw) : emptyAdaptiveState();
  } catch {
    return emptyAdaptiveState();
  }
}

export function saveAdaptive(state: AdaptiveState): boolean {
  try {
    localStorage.setItem(ADAPTIVE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Records an attempt (reread, pure update, write) and returns the new state. */
export function recordAdaptiveAttempt(
  key: string,
  level: Difficulty,
  outcome: AttemptOutcome,
  now: number = Date.now(),
): AdaptiveState {
  const next = recordAttempt(loadAdaptive(), key, level, outcome, now);
  saveAdaptive(next);
  return next;
}
