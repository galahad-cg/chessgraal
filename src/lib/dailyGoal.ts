/** Daily goal and training streak, computed on the sessions already recorded (no new storage key). */

import { getActiveLanguage } from "../i18n";

/** Positions to go through each day: a session of ten positions. */
export const DAILY_GOAL = 10;
export const WEEKLY_GOAL = 50;

type DaySession = { completedAt: string; status: string; attempts: number; completed: number };

/** Local day in YYYY-MM-DD format. A session counts for the day it was finished, even when started earlier and resumed. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Positions gone through in the sessions finished today. */
export function todayPositions(sessions: DaySession[], now: Date = new Date()): number {
  const today = dayKey(now);
  return sessions
    .filter((session) => session.status === "completed" && dayKey(new Date(session.completedAt)) === today)
    .reduce((sum, session) => sum + session.completed, 0);
}

export type WeekDay = { date: Date; positions: number; practised: boolean };

/** Monday to Sunday of the current week: what the finished sessions of each day add up to. */
export function weekDays(sessions: DaySession[], now: Date = new Date()): WeekDay[] {
  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const done = sessions.filter((session) => session.status === "completed" && dayKey(new Date(session.completedAt)) === dayKey(date));
    return { date, positions: done.reduce((sum, session) => sum + session.completed, 0), practised: done.some((session) => session.attempts > 0) };
  });
}

/** Consecutive days with at least one finished session; the streak still holds if today has not started but yesterday counts. */
export function activeStreak(sessions: DaySession[], now: Date = new Date()): number {
  return streakOfDays(new Set(sessions.filter((session) => session.status === "completed" && session.attempts > 0).map((session) => dayKey(new Date(session.completedAt)))), now);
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
  const days = french ? `${streak} ${streak === 1 ? "jour" : "jours"} d'affilée` : `${streak} ${streak === 1 ? "day" : "days"} in a row`;
  if (positions >= DAILY_GOAL) return french ? (streak > 1 ? `Objectif du jour atteint · ${days}.` : "Objectif du jour atteint.") : (streak > 1 ? `Daily goal reached · ${days}.` : "Daily goal reached.");
  const left = DAILY_GOAL - positions;
  return french
    ? `Encore ${left} exercice${left > 1 ? "s" : ""} pour l'objectif du jour${streak > 0 ? ` · ${days}` : ""}.`
    : `${left} more exercise${left > 1 ? "s" : ""} to reach the daily goal${streak > 0 ? ` · ${days}` : ""}.`;
}
