import { resyncTrainingReminder } from "./trainingReminder";
const KEY = "chessgraal-default-player-v1";

/** Followed player's username, settable in the settings; empty string as long as none is chosen (no guessed identification). */
export function getDefaultPlayer(): string {
  try {
    return localStorage.getItem(KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

/** Import of a chess.com / lichess account: this username becomes the followed player's, but only if none is already set. */
export function adoptDefaultPlayer(name: string): void {
  if (!getDefaultPlayer()) setDefaultPlayer(name);
}

/** An empty name clears the setting. */
export function setDefaultPlayer(name: string): void {
  try {
    const value = name.trim();
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch {
    // Optional local preference.
  }
  resyncTrainingReminder();
}
