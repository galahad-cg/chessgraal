import { keepSessions, readSessions, recordPractice, saveSession, subscribePractice, writeSessions, type SessionRecord } from "../components/training/trainingSessions";
import { activeStreak, dayKey, exercisesByDay, todayPositions } from "../lib/dailyGoal";

const now = new Date(2026, 10, 17, 15, 0);
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
const session = (id: string, days: number): SessionRecord => ({ id, startedAt: daysAgo(days).toISOString(), completedAt: daysAgo(days).toISOString(), status: "completed", planned: 10, completed: 10, attempts: 10, successes: 8, durationSeconds: 60 });

beforeEach(() => localStorage.clear());

describe("recordPractice", () => {
  it("keeps a single record per day and tells the listeners which one is the first", () => {
    const first: boolean[] = [];
    const stop = subscribePractice((firstToday) => first.push(firstToday));
    recordPractice(true, now);
    recordPractice(false, now);
    stop();
    recordPractice(true, now);
    expect(readSessions()).toHaveLength(1);
    expect(readSessions()[0]).toMatchObject({ completed: 3, attempts: 3, successes: 2 });
    expect(first).toEqual([true, false]);
    expect(todayPositions(readSessions(), now)).toBe(3);
  });
});

describe("saveSession", () => {
  const quit = (days: number, completed: number): SessionRecord => ({ ...session("s", days), status: "abandoned", completed, attempts: completed });

  it("keeps one record and leaves on their day the exercises done before", () => {
    saveSession(quit(2, 3));
    saveSession(quit(2, 4));
    saveSession(quit(1, 7));
    saveSession(session("s", 0));
    expect(readSessions()).toHaveLength(1);
    const done = exercisesByDay(readSessions());
    expect([2, 1, 0].map((days) => done.get(dayKey(daysAgo(days))))).toEqual([4, 3, 3]);
    expect(activeStreak(readSessions(), now)).toBe(3);
  });

  it("does not make a new day out of a session reopened without doing anything", () => {
    saveSession(quit(1, 4));
    saveSession(quit(0, 4));
    expect(todayPositions(readSessions(), now)).toBe(0);
    expect(activeStreak(readSessions(), now)).toBe(1);
  });

  it("keeps the earlier days when older records are folded", () => {
    saveSession(quit(2, 4));
    saveSession(quit(1, 7));
    writeSessions([...Array.from({ length: 30 }, (_, index) => session(`t${index}`, 0)), ...readSessions()]);
    const done = exercisesByDay(readSessions());
    expect([2, 1].map((days) => done.get(dayKey(daysAgo(days))))).toEqual([4, 3]);
  });
});

describe("keepSessions", () => {
  it("keeps a streak longer than the detailed records", () => {
    const records = Array.from({ length: 90 }, (_, index) => session(`s${index}`, Math.floor(index / 2)));
    const kept = writeSessions(records);
    expect(kept).toHaveLength(30 + 30);
    expect(activeStreak(readSessions(), now)).toBe(45);
    expect(keepSessions(kept)).toEqual(kept);
  });
});
