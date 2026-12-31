/** One Elo per tactical theme, on the Lichess puzzle scale, and the medal it has earned. A medal is kept when the Elo drops. */
import { L } from "./hints/core";
import type { Difficulty } from "./adaptive";
import type { TacticThemeId } from "./tacticThemes";

/** From the first to the last, the same scale as the weekly cups: the Elo to reach and the puzzles played in the theme since the start, more at each step. */
export const MEDALS = [
  { id: "plastic", from: 0, puzzles: 10 },
  { id: "wood", from: 1000, puzzles: 25 },
  { id: "bronze", from: 1200, puzzles: 50 },
  { id: "silver", from: 1400, puzzles: 85 },
  { id: "gold", from: 1600, puzzles: 130 },
  { id: "platinum", from: 1900, puzzles: 185 },
  { id: "diamond", from: 2200, puzzles: 250 },
] as const;
export type MedalId = (typeof MEDALS)[number]["id"];
/** Below this number of puzzles the Elo says too little: no medal yet. */
export const MEDAL_MIN_PUZZLES = MEDALS[0].puzzles;

export type ThemeRating = { rating: number; played: number; medal: MedalId | null };
export type ThemeRatings = Partial<Record<TacticThemeId, ThemeRating>>;

const rank = (medal: MedalId | null) => MEDALS.findIndex((step) => step.id === medal);

export const isBetterMedal = (medal: MedalId, held: MedalId | null): boolean => rank(medal) > rank(held);

/** The medal that follows the one held, null after the last one. */
export const medalAbove = (held: MedalId | null) => MEDALS[rank(held) + 1] ?? null;

/** The medal after a puzzle: the one held, or the very next one when its Elo and its number of puzzles are reached. None is ever skipped. */
export function medalAfter(held: MedalId | null, rating: number, played: number): MedalId | null {
  const next = medalAbove(held);
  return next && rating >= next.from && played >= next.puzzles ? next.id : held;
}

/** What the medal after the one held still asks for: Elo points and puzzles, null after the last one. */
export function medalNeeds({ rating, played, medal }: ThemeRating): { id: MedalId; elo: number; puzzles: number } | null {
  const next = medalAbove(medal);
  return next && { id: next.id, elo: Math.max(0, Math.ceil(next.from - rating)), puzzles: Math.max(0, next.puzzles - played) };
}

/** Way to the next medal, from 0 to 1, on what it asks for first: the Elo since the medal held, then the number of puzzles. */
export function medalProgress({ rating, played, medal }: ThemeRating): number {
  const next = medalAbove(medal);
  if (!next) return 1;
  const base = MEDALS[rank(medal)]?.from ?? 0;
  const share = rating < next.from ? (rating - base) / (next.from - base) : played / next.puzzles;
  return Math.min(1, Math.max(0, share));
}

/** The medal an Elo is worth outside the themes, after that many puzzles. */
export const medalWorth = (rating: number, played: number): MedalId | null =>
  MEDALS.filter((step) => rating >= step.from && played >= step.puzzles).at(-1)?.id ?? null;

/** Longest mate asked at this medal: in 1 without any, then one more move per medal, and no limit at the last one. */
export const longestMate = (medal: MedalId | null): number => (medal === MEDALS.at(-1)!.id ? Infinity : rank(medal) + 2);

/** Same for the other themes, where a tactic takes two moves at least: up to 2, then one more at bronze and at gold, and no limit at the last one. */
export const longestTactic = (medal: MedalId | null): number => (medal === MEDALS.at(-1)!.id ? Infinity : Math.max(2, 2 + Math.floor(rank(medal) / 2)));

/** Which of your own mistakes a session favours at this medal: the costliest up to wood (1), then the middle ones (2), and the finest from gold (3). */
export const mistakeLevel = (medal: MedalId | null): Difficulty => (rank(medal) < 2 ? 1 : rank(medal) < 4 ? 2 : 3);

export function medalName(medal: MedalId): string {
  switch (medal) {
    case "plastic": return L("Plastique", "Plastic");
    case "wood": return L("Bois", "Wood");
    case "bronze": return L("Bronze", "Bronze");
    case "silver": return L("Argent", "Silver");
    case "gold": return L("Or", "Gold");
    case "platinum": return L("Platine", "Platinum");
    case "diamond": return L("Diamant", "Diamond");
  }
}

/** The material inside a sentence: “encore 4 pour l’or”. */
export function medalMetal(medal: MedalId): string {
  switch (medal) {
    case "plastic": return L("le plastique", "plastic");
    case "wood": return L("le bois", "wood");
    case "bronze": return L("le bronze", "bronze");
    case "silver": return L("l’argent", "silver");
    case "gold": return L("l’or", "gold");
    case "platinum": return L("le platine", "platinum");
    case "diamond": return L("le diamant", "diamond");
  }
}

/** Rereads what was saved; an entry without the right format is left out. */
export function parseThemeRatings(value: unknown): ThemeRatings | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return Object.fromEntries(Object.entries(value as Record<string, Partial<ThemeRating> | null>).flatMap(([theme, entry]) =>
    entry && Number.isFinite(entry.rating) && Number.isFinite(entry.played)
      ? [[theme, { rating: Number(entry.rating), played: Number(entry.played), medal: MEDALS.find((step) => step.id === entry.medal)?.id ?? null }]]
      : []));
}
