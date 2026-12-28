/** Weekly cups: the days at the daily goal give a cup, from plastic to diamond like the medals. Computed on the recorded sessions, for past weeks too. */

import { DAILY_GOAL, dayKey, weekDays, type WeekDay } from "./dailyGoal";
import { L } from "./hints/core";
import { isBetterMedal, MEDALS, type MedalId } from "./themeRatings";

/** Days at the goal needed for each cup: one more step every day, in the order of the medals. */
export const CUP_STEPS: { cup: MedalId; days: number }[] = MEDALS.map(({ id }, index) => ({ cup: id, days: index + 1 }));
/** Past weeks on the shelf: as many as the days shown above it. */
const SHELF_WEEKS = 7;
/** Monday of the last week whose recap was closed. */
const RECAP_SEEN_KEY = "chessgraal-week-recap-v1";
/** Best cup already announced, with the Monday of its week: “2026-11-16|bronze”. */
const CUP_SEEN_KEY = "chessgraal-cup-seen-v1";

type Sessions = Parameters<typeof weekDays>[0];
export type PastWeek = { monday: Date; days: number };

export const reachedDays = (week: WeekDay[]): number => week.filter((day) => day.positions >= DAILY_GOAL).length;
export const cupFor = (days: number): MedalId | null => CUP_STEPS.filter((step) => days >= step.days).at(-1)?.cup ?? null;

export function cupName(cup: MedalId): string {
  switch (cup) {
    case "plastic": return L("Coupe en plastique", "Plastic cup");
    case "wood": return L("Coupe en bois", "Wooden cup");
    case "bronze": return L("Coupe de bronze", "Bronze cup");
    case "silver": return L("Coupe d’argent", "Silver cup");
    case "gold": return L("Coupe d’or", "Gold cup");
    case "platinum": return L("Coupe de platine", "Platinum cup");
    case "diamond": return L("Coupe de diamant", "Diamond cup");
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

/** The cup within reach tomorrow; none once the week is over. */
export function tomorrowCup(week: WeekDay[], now: Date = new Date()): MedalId | null {
  const lastDay = dayKey(week[6].date) === dayKey(now);
  return lastDay ? null : CUP_STEPS[reachedDays(week)]?.cup ?? null;
}
/** “, la coupe d’argent t’attend demain”, or nothing. */
export function tomorrowClause(week: WeekDay[], now: Date = new Date()): string {
  const cup = tomorrowCup(week, now);
  return cup ? L(`, la ${cupName(cup).toLowerCase()} t’attend demain`, `, the ${cupName(cup).toLowerCase()} awaits you tomorrow`) : "";
}
/** “3 jours réussis cette semaine, la coupe d’argent t’attend demain”. */
export function cupLine(week: WeekDay[], now: Date = new Date()): string {
  const reached = reachedDays(week);
  return L(`${reached} jour(s) réussi(s) cette semaine`, `${reached} day(s) reached this week`) + tomorrowClause(week, now);
}

/** This week's cup, until it is announced; a better one later in the week is announced again. */
export function cupWon(week: WeekDay[], seen: string | null): MedalId | null {
  const cup = cupFor(reachedDays(week));
  const [monday, name] = (seen ?? "").split("|");
  const known = monday === dayKey(week[0].date) ? MEDALS.find(({ id }) => id === name)?.id ?? null : null;
  return cup && isBetterMedal(cup, known) ? cup : null;
}
export function readCupSeen(): string | null {
  try { return localStorage.getItem(CUP_SEEN_KEY); } catch { return null; }
}
export function markCupSeen(week: WeekDay[], cup: MedalId): string {
  const value = `${dayKey(week[0].date)}|${cup}`;
  try { localStorage.setItem(CUP_SEEN_KEY, value); } catch { /* Private mode: announced again at the next launch. */ }
  return value;
}
