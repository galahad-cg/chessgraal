import { resyncTrainingReminder } from "./trainingReminder";
import { SAMPLE_PLAYER } from "./samplePgn";
const KEY = "chessgraal-default-player-v1";

/** Followed player's username, settable in the settings; empty string as long as none is chosen (no guessed identification). */
export function getDefaultPlayer(): string {
  try {
    return localStorage.getItem(KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

/** Import of a chess.com / lichess account: this username becomes the followed player's, but only if none is already set (or only the sample game's). */
export function adoptDefaultPlayer(name: string): void {
  const current = getDefaultPlayer();
  if (!current || current === SAMPLE_PLAYER) setDefaultPlayer(name);
}

/** « Try with a sample game »: the sample's losing side is followed, unless the user already chose a name. */
export function adoptSamplePlayer(): void {
  if (!getDefaultPlayer()) setDefaultPlayer(SAMPLE_PLAYER);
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
