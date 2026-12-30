/**
 * Mastery of the workshops without rated positions (traps, openings, endgames): how many are learned, and the medal it
 * gives. The medal is kept when some are forgotten. The puzzles have an Elo instead (`themeRatings`).
 */
import { isBetterMedal, MEDALS, type MedalId } from "./themeRatings";
import { readStoredJson } from "./storageSafety";

export type MasteryKind = "traps" | "openings" | "endgames";
const MASTERY_KEY = "chessgraal-mastery-v1";

/** Share of the whole for each medal; the first one learned gives the plastic. */
const SHARES = [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1];
/** The opening base is too large to be learned whole: a number of openings instead. */
const OPENING_STEPS = [1, 2, 3, 5, 8, 12, 16];

/** Number to learn for each medal; `total` null for a base nobody finishes. */
export function masterySteps(total: number | null): { id: MedalId; from: number }[] {
  return MEDALS.map(({ id }, index) => ({ id, from: total === null ? OPENING_STEPS[index] : Math.max(1, Math.ceil(total * SHARES[index])) }));
}
export const masteryMedal = (learned: number, total: number | null): MedalId | null => masterySteps(total).filter((step) => learned >= step.from).at(-1)?.id ?? null;

/** The next medal worth more than the one held, and how many are left to learn for it. */
export function nextMedal(learned: number, total: number | null, held: MedalId | null): { id: MedalId; left: number } | null {
  const step = masterySteps(total).find(({ id, from }) => from > learned && isBetterMedal(id, held));
  return step ? { id: step.id, left: step.from - learned } : null;
}

/** The best medal of each workshop. */
export function heldMasteryMedals(): Partial<Record<MasteryKind, MedalId>> {
  const raw = readStoredJson(MASTERY_KEY, null) as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries((["traps", "openings", "endgames"] as const).flatMap((kind) => {
    const medal = MEDALS.find(({ id }) => id === raw[kind])?.id;
    return medal ? [[kind, medal]] : [];
  }));
}

/** How many are learned in each workshop, as last counted: the award window says what the next medal needs. */
const counted: Partial<Record<MasteryKind, { learned: number; total: number | null }>> = {};
export const lastCount = (kind: MasteryKind) => counted[kind] ?? null;

/** Counts what is learned in a workshop, and gives its best medal. */
export function countMastery(kind: MasteryKind, learned: number, total: number | null): MedalId | null {
  counted[kind] = { learned, total };
  return keepMedal(kind, masteryMedal(learned, total));
}

/** The best medal of this workshop, saved the day it is reached. */
export function keepMedal(kind: MasteryKind, reached: MedalId | null): MedalId | null {
  const kept = heldMasteryMedals();
  const held = kept[kind] ?? null;
  if (!reached || !isBetterMedal(reached, held)) return held;
  try { localStorage.setItem(MASTERY_KEY, JSON.stringify({ ...kept, [kind]: reached })); } catch { /* Shown all the same, saved another time. */ }
  return reached;
}
