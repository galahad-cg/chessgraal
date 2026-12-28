/** A theme suggested for the day, never compulsory: where the player is weakest, and not the same one two days running. */
import { dayKey } from "./dailyGoal";
import { PUZZLE_SESSION_SIZE, type PuzzleLogEntry } from "./puzzles";
import { readStoredJson } from "./storageSafety";
import type { TacticThemeId } from "./tacticThemes";
import { MEDAL_MIN_PUZZLES, type ThemeRatings } from "./themeRatings";

const KEY = "chessgraal-theme-of-day-v1";
/** Below this many rated themes, “the lowest Elo” would only name one of the few already tried. */
const RATED_ENOUGH = 3;

export type ThemeReason = "missed" | "lowest" | "discover";
export type ThemeOfDay = { day: string; theme: TacticThemeId; reason: ThemeReason };

/** A signal missed in the player's own games first, then the lowest Elo, then a theme to discover. `themes` is in display order. */
export function pickThemeOfDay(themes: TacticThemeId[], ratings: ThemeRatings, missed: ReadonlySet<TacticThemeId>, day: string, previous: TacticThemeId | null): ThemeOfDay | null {
  const open = themes.filter((theme) => theme !== previous);
  const elo = (theme: TacticThemeId) => ratings[theme]?.rating ?? 0;
  const lowest = (list: TacticThemeId[]) => [...list].sort((a, b) => elo(a) - elo(b))[0];
  const rated = open.filter((theme) => (ratings[theme]?.played ?? 0) >= MEDAL_MIN_PUZZLES);
  const signal = lowest(open.filter((theme) => missed.has(theme)));
  if (signal) return { day, theme: signal, reason: "missed" };
  if (rated.length >= RATED_ENOUGH) return { day, theme: lowest(rated), reason: "lowest" };
  // The one already started the furthest, otherwise the next of the list.
  const fresh = open.filter((theme) => !rated.includes(theme)).sort((a, b) => (ratings[b]?.played ?? 0) - (ratings[a]?.played ?? 0))[0];
  return fresh ? { day, theme: fresh, reason: "discover" } : null;
}

/** Today's theme: drawn once, it stays the same all day even when the Elo moves. */
export function themeOfDay(themes: TacticThemeId[], ratings: ThemeRatings, missed: ReadonlySet<TacticThemeId>, now: Date = new Date()): ThemeOfDay | null {
  const day = dayKey(now);
  const saved = readStoredJson(KEY, null) as Partial<ThemeOfDay> | null;
  const known = saved && themes.find((theme) => theme === saved.theme);
  if (known && saved.day === day && (saved.reason === "missed" || saved.reason === "lowest" || saved.reason === "discover")) return { day, theme: known, reason: saved.reason };
  const picked = pickThemeOfDay(themes, ratings, missed, day, known ?? null);
  try { if (picked) localStorage.setItem(KEY, JSON.stringify(picked)); } catch { /* Drawn again next time. */ }
  return picked;
}

/** Puzzles of this theme played today, up to a full session. */
export function themeDoneToday(log: PuzzleLogEntry[], { theme, day }: ThemeOfDay): number {
  return Math.min(PUZZLE_SESSION_SIZE, log.filter((entry) => entry.theme === theme && dayKey(new Date(entry.at)) === day).length);
}
