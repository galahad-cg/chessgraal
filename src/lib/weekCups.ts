/** Weekly cups: the days at the daily goal give a cup, from plastic to platinum like the medals. Computed on the recorded sessions, for past weeks too. */

import { DAILY_GOAL, dayKey, weekDays, type WeekDay } from "./dailyGoal";
import { L } from "./hints/core";
import type { MedalId } from "./themeRatings";

/** Days at the goal needed for each cup, from the first to the last; the first day already gives one. */
export const CUP_STEPS: { cup: MedalId; days: number }[] = [
  { cup: "plastic", days: 1 }, { cup: "bronze", days: 3 }, { cup: "silver", days: 5 }, { cup: "gold", days: 6 }, { cup: "platinum", days: 7 },
];
/** Past weeks on the shelf: as many as the days shown above it. */
const SHELF_WEEKS = 7;
/** Monday of the last week whose recap was closed. */
const RECAP_SEEN_KEY = "chessgraal-week-recap-v1";

type Sessions = Parameters<typeof weekDays>[0];
export type PastWeek = { monday: Date; days: number };

export const reachedDays = (week: WeekDay[]): number => week.filter((day) => day.positions >= DAILY_GOAL).length;
export const cupFor = (days: number): MedalId | null => CUP_STEPS.filter((step) => days >= step.days).at(-1)?.cup ?? null;
/** The first cup not won yet. */
export const nextStep = (days: number) => CUP_STEPS.find((step) => days < step.days) ?? null;

export function cupName(cup: MedalId): string {
  switch (cup) {
    case "plastic": return L("Coupe en plastique", "Plastic cup");
    case "bronze": return L("Coupe de bronze", "Bronze cup");
    case "silver": return L("Coupe d’argent", "Silver cup");
    case "gold": return L("Coupe d’or", "Gold cup");
    case "platinum": return L("Coupe de platine", "Platinum cup");
  }
}

/** The weeks before the current one, oldest first. */
export function pastWeeks(sessions: Sessions, now: Date = new Date(), count = SHELF_WEEKS): PastWeek[] {
  return Array.from({ length: count }, (_, index) => {
    const inWeek = new Date(now);
    inWeek.setDate(now.getDate() - 7 * (count - index));
    const week = weekDays(sessions, inWeek);
    return { monday: week[0].date, days: reachedDays(week) };
  });
}

/** Last week, until its recap is closed; a week without one day at the goal is not brought up. */
export function recapDue(lastWeek: PastWeek | undefined, seen: string | null): PastWeek | null {
  return lastWeek && lastWeek.days > 0 && dayKey(lastWeek.monday) !== seen ? lastWeek : null;
}
export function readRecapSeen(): string | null {
  try { return localStorage.getItem(RECAP_SEEN_KEY); } catch { return null; }
}
export function markRecapSeen(week: PastWeek): string {
  const key = dayKey(week.monday);
  try { localStorage.setItem(RECAP_SEEN_KEY, key); } catch { /* Private mode: the recap only comes back at the next launch. */ }
  return key;
}
