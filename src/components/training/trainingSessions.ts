import { L } from "../../lib/hints/core";
import { classificationLabel } from "../../lib/reviewFormat";
/** Recorded training sessions (localStorage) and their labels. */
export const SESSION_STORAGE_KEY = "chessgraal-training-sessions-v1";
export type SessionRecord = {
  id: string; startedAt: string; completedAt: string; status: "completed" | "abandoned";
  planned: number; completed: number; attempts: number; successes: number; durationSeconds: number;
  /** Session on a flaw: its name and the positions solved on the first try, without a hint. */
  flaw?: string; held?: number;
};
export function readSessions(): SessionRecord[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is SessionRecord => !!item && typeof item === "object" && typeof item.startedAt === "string" && typeof item.completedAt === "string") : [];
  } catch { return []; }
}
/**
 * End of a session: a finished session stops at the last answer (the click on « Suivant » may come well after);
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
