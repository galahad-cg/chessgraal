/** Daily goal and training streak, computed on the sessions already recorded (no new storage key). */

import { getActiveLanguage } from "../i18n";

/** Positions to go through each day: a session of ten positions. */
export const DAILY_GOAL = 10;
export const WEEKLY_GOAL = 50;

/** `earlier`: what a session resumed on a later day had already done on each previous day (part of `completed`). */
type DaySession = { completedAt: string; status: string; attempts: number; completed: number; earlier?: Record<string, number> };

/** Local day in YYYY-MM-DD format. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Exercises of a session that belong to the day of its last record. */
export function lastDayCount(session: DaySession): number {
  return Math.max(0, session.completed - Object.values(session.earlier ?? {}).reduce((sum, done) => sum + done, 0));
}

/** Exercises done each day, finished session or not: what counts is the work, not reaching the end. */
export function exercisesByDay(sessions: DaySession[]): Map<string, number> {
  const days = new Map<string, number>();
  const add = (day: string, done: number) => { if (done > 0) days.set(day, (days.get(day) ?? 0) + done); };
  for (const session of sessions) {
    add(dayKey(new Date(session.completedAt)), lastDayCount(session));
    for (const [day, done] of Object.entries(session.earlier ?? {})) add(day, done);
  }
  return days;
}

/** Days with at least one exercise answered (a solution only looked at does not make a day). */
export function practisedDays(sessions: DaySession[]): Set<string> {
  return new Set(exercisesByDay(sessions.filter((session) => session.attempts > 0)).keys());
}

/** Exercises done today. */
export function todayPositions(sessions: DaySession[], now: Date = new Date()): number {
  return exercisesByDay(sessions).get(dayKey(now)) ?? 0;
}

export type WeekDay = { date: Date; positions: number; practised: boolean };

/** Monday to Sunday of the current week: what was done each day. */
export function weekDays(sessions: DaySession[], now: Date = new Date()): WeekDay[] {
  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const done = exercisesByDay(sessions);
  const practised = practisedDays(sessions);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return { date, positions: done.get(dayKey(date)) ?? 0, practised: practised.has(dayKey(date)) };
  });
}

/** Consecutive days with at least one exercise; the streak still holds if today has not started but yesterday counts. */
export function activeStreak(sessions: DaySession[], now: Date = new Date()): number {
  return streakOfDays(practisedDays(sessions), now);
}

/** Consecutive days present in `days` (keys of `dayKey`), up to today, or yesterday if today is not there yet. */
export function streakOfDays(days: Set<string>, now: Date = new Date()): number {
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor)) && streak < 365) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
  return streak;
}

/** A line to say where the player stands today. */
export function dailyGoalLine(positions: number, streak: number): string {
  const french = getActiveLanguage() === "fr";
  // One day is not yet "in a row": it is said as a streak that has started.
  const days = streak === 1 ? (french ? "série lancée" : "streak started") : french ? `${streak} jours d'affilée` : `${streak} days in a row`;
  if (positions >= DAILY_GOAL) return french ? (streak > 1 ? `Objectif du jour atteint · ${days}.` : "Objectif du jour atteint.") : (streak > 1 ? `Daily goal reached · ${days}.` : "Daily goal reached.");
  const left = DAILY_GOAL - positions;
  return french
    ? `Encore ${left} exercice${left > 1 ? "s" : ""} pour l'objectif du jour${streak > 0 ? ` · ${days}` : ""}.`
    : `${left} more exercise${left > 1 ? "s" : ""} to reach the daily goal${streak > 0 ? ` · ${days}` : ""}.`;
}
