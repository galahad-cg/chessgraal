import { keepSessions, readSessions, recordPractice, subscribePractice, writeSessions, type SessionRecord } from "../components/training/trainingSessions";
import { activeStreak, todayPositions } from "../lib/dailyGoal";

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

describe("keepSessions", () => {
  it("keeps a streak longer than the detailed records", () => {
    const records = Array.from({ length: 90 }, (_, index) => session(`s${index}`, Math.floor(index / 2)));
    const kept = writeSessions(records);
    expect(kept).toHaveLength(30 + 30);
    expect(activeStreak(readSessions(), now)).toBe(45);
    expect(keepSessions(kept)).toEqual(kept);
  });
});
