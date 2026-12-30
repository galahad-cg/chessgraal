/**
 * An opening, a trap and an endgame suggested for the day, on the model of the daily puzzle: something not learned yet
 * (for the endgames, a notch above what is already learned), drawn once a day and never the same two days running.
 */
import { dayKey } from "./dailyGoal";
import { trapKnown } from "./drill";
import { endgameLearned, type EndgameDrill, type EndgameState } from "./endgames";
import { studyId, type OpeningStudy } from "./openingBook";
import { FEATURED_FAMILIES } from "./openingIdeas";
import { hash, type DailyStatus } from "./puzzleModes";
import { readStoredJson } from "./storageSafety";
import { TRAPS, type TrapProgress } from "./traps";

export const WORKSHOP_OF_DAY_KEY = "chessgraal-workshop-of-day-v1";
export type DayKind = "opening" | "trap" | "endgame";
/** `level`: difficulty, for the endgames only. */
export type DayCandidate = { id: string; learned: boolean; lastAt: string | null; lastOk: boolean; level?: number };

export const openingCandidates = (study: OpeningStudy): DayCandidate[] => FEATURED_FAMILIES.map((id) => {
  const entries = (["w", "b"] as const).flatMap((color) => study[studyId(color, id, null)] ?? []);
  const last = [...entries].sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt))[0];
  return { id, learned: entries.some((entry) => entry.streak >= 2), lastAt: last?.lastAt ?? null, lastOk: last?.lastOk ?? false };
});

export const trapCandidates = (progress: TrapProgress): DayCandidate[] => TRAPS.map((trap) => {
  const known = trapKnown(trap, progress);
  return { id: trap.id, learned: known, lastAt: progress[trap.id]?.last ?? null, lastOk: known };
});

export const endgameCandidates = (drills: readonly EndgameDrill[], state: EndgameState): DayCandidate[] => drills.map(({ id, level }) => {
  const entry = state.entries[id];
  return { id, level, learned: endgameLearned(state, id), lastAt: entry?.lastAt ?? null, lastOk: entry?.lastOk ?? false };
});

/** The first level with less than half of its endgames learned: the one above what is already held. */
function challengeLevel(candidates: readonly DayCandidate[]): number | undefined {
  const levels = [...new Set(candidates.flatMap(({ level }) => level ?? []))].sort((a, b) => a - b);
  return levels.find((level) => {
    const own = candidates.filter((candidate) => candidate.level === level);
    return own.filter(({ learned }) => learned).length * 2 < own.length;
  }) ?? levels.at(-1);
}

/** Not learned yet, at the challenge level first; once everything is learned, the one played the longest ago. */
export function pickOfDay(candidates: readonly DayCandidate[], day: string, previous: string | null): string | null {
  const others = candidates.filter(({ id }) => id !== previous);
  const pool = others.length ? others : candidates;
  const open = pool.filter(({ learned }) => !learned);
  const target = challengeLevel(candidates);
  const challenge = open.filter(({ level }) => level === target);
  const draw = challenge.length ? challenge : open;
  if (draw.length) return draw[hash(day) % draw.length].id;
  return [...pool].sort((a, b) => Date.parse(a.lastAt ?? "") - Date.parse(b.lastAt ?? ""))[0]?.id ?? null;
}

type Saved = Partial<Record<DayKind, { day?: unknown; id?: unknown }>>;

/** Today's pick and its result: once drawn, it stays the same all day even when it has been learned meanwhile. */
export function workshopOfDay(kind: DayKind, candidates: readonly DayCandidate[], now: Date = new Date()): { id: string; status: DailyStatus } | null {
  const day = dayKey(now);
  const raw = readStoredJson(WORKSHOP_OF_DAY_KEY, null);
  const saved: Saved = raw && typeof raw === "object" ? raw as Saved : {};
  const known = candidates.find(({ id }) => id === saved[kind]?.id);
  let id = known && saved[kind]?.day === day ? known.id : null;
  if (!id) {
    id = pickOfDay(candidates, day, known?.id ?? null);
    if (!id) return null;
    try { localStorage.setItem(WORKSHOP_OF_DAY_KEY, JSON.stringify({ ...saved, [kind]: { day, id } })); } catch { /* Drawn again next time. */ }
  }
  const candidate = candidates.find((entry) => entry.id === id)!;
  const today = candidate.lastAt !== null && dayKey(new Date(candidate.lastAt)) === day;
  return { id, status: !today ? "todo" : candidate.lastOk ? "solved" : "failed" };
}
