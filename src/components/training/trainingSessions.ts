import { L } from "../../lib/hints/core";
import { classificationLabel } from "../../lib/reviewFormat";
import { dayKey, lastDayCount } from "../../lib/dailyGoal";
/** Recorded training sessions (localStorage) and their labels. */
export const SESSION_STORAGE_KEY = "chessgraal-training-sessions-v1";
export type SessionRecord = {
  /** "abandoned": not finished (in progress or quit); it still counts for the day. */
  id: string; startedAt: string; completedAt: string; status: "completed" | "abandoned";
  planned: number; completed: number; attempts: number; successes: number; durationSeconds: number;
  /** Session on a flaw: its name and the positions solved on the first try, without a hint. */
  flaw?: string; held?: number;
  /** Resumed on a later day: the exercises done on each previous day. */
  earlier?: Record<string, number>;
};
export function readSessions(): SessionRecord[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is SessionRecord => !!item && typeof item === "object" && typeof item.startedAt === "string" && typeof item.completedAt === "string") : [];
  } catch { return []; }
}
/** Records kept in full; older days are folded into one record each, so that a long streak never loses its first days. */
const DETAILED = 30;
const DAYS = 400;
export function keepSessions(records: SessionRecord[]): SessionRecord[] {
  const days = new Map<string, SessionRecord>();
  for (const record of records.slice(DETAILED)) {
    if (!record.completed) continue;
    const key = dayKey(new Date(record.completedAt));
    const day = days.get(key);
    const earlier = { ...day?.earlier };
    for (const [before, done] of Object.entries(record.earlier ?? {})) earlier[before] = (earlier[before] ?? 0) + done;
    days.set(key, day
      ? { ...day, earlier, planned: day.planned + record.planned, completed: day.completed + record.completed, attempts: day.attempts + record.attempts, successes: day.successes + record.successes, durationSeconds: day.durationSeconds + record.durationSeconds }
      : { ...record, id: `day-${key}`, status: "completed", flaw: undefined, held: undefined });
  }
  return [...records.slice(0, DETAILED), ...[...days.values()].slice(0, DAYS)];
}
/** Saves the records, newest first, and returns what was kept. */
export function writeSessions(records: SessionRecord[]): SessionRecord[] {
  const kept = keepSessions(records);
  try { localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(kept)); } catch { /* The session stays usable if storage is unavailable. */ }
  return kept;
}

/** Saves a session over its previous record, keeping on their day the exercises done before today. */
export function saveSession(record: SessionRecord): SessionRecord[] {
  const records = readSessions();
  const previous = records.find((other) => other.id === record.id);
  const earlier = { ...previous?.earlier };
  if (previous && dayKey(new Date(previous.completedAt)) !== dayKey(new Date(record.completedAt))) {
    const done = lastDayCount(previous);
    if (done) earlier[dayKey(new Date(previous.completedAt))] = done;
  }
  return writeSessions([Object.keys(earlier).length ? { ...record, earlier } : record, ...records.filter((other) => other.id !== record.id)]);
}

const practiceListeners = new Set<(firstToday: boolean) => void>();
export function subscribePractice(listener: (firstToday: boolean) => void) {
  practiceListeners.add(listener);
  return () => { practiceListeners.delete(listener); };
}
/** Work done outside a session (an opening or trap line, a time-trial puzzle): one record per day, so it never crowds the sessions out. */
export function recordPractice(success: boolean, now = new Date()) {
  const id = `practice-${dayKey(now)}`;
  const sessions = readSessions();
  const today = sessions.find((session) => session.id === id);
  const done = (today?.completed ?? 0) + 1;
  const at = now.toISOString();
  const record: SessionRecord = { id, startedAt: today?.startedAt ?? at, completedAt: at, status: "completed", planned: done, completed: done, attempts: done, successes: (today?.successes ?? 0) + (success ? 1 : 0), durationSeconds: 0 };
  writeSessions([record, ...sessions.filter((session) => session.id !== id)]);
  practiceListeners.forEach((listener) => listener(!today));
}

/**
 * End of a session: a finished session stops at the last answer (the click on “Suivant” may come well after);
 * an abandoned session, or one with no valid answer since its start, stops now.
 */
export function sessionEnd(status: SessionRecord["status"], startedAt: string, lastAnswerAt: number | null, now: Date): Date {
  return status === "completed" && lastAnswerAt !== null && lastAnswerAt >= Date.parse(startedAt) ? new Date(lastAnswerAt) : now;
}
export function formatDuration(seconds: number) { const mins = Math.floor(seconds / 60); const secs = seconds % 60; return mins ? `${mins} min ${secs} s` : `${secs} s`; }
export function classificationName(classification: string): string {
  switch (classification) {
    case "missed-mate": return L("Mat en un manqué", "Missed mate in one");

    default: return classificationLabel(classification);
  }
}
