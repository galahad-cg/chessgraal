import { DAILY_GOAL, activeStreak, dailyGoalLine, todayPositions, weekDays } from "../lib/dailyGoal";

const now = new Date(2026, 10, 17, 15, 0);
const at = (daysAgo: number, attempts = 5, status = "completed") => {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  return { completedAt: date.toISOString(), status, attempts, completed: attempts };
};

describe("todayPositions", () => {
  it("additionne les séances d'aujourd'hui seulement, terminées ou quittées", () => {
    expect(todayPositions([at(0, 4), at(0, 3), at(1, 9), at(0, 8, "abandoned")], now)).toBe(15);
    expect(todayPositions([], now)).toBe(0);
  });
});

describe("weekDays", () => {
  it("va du lundi au dimanche, séances quittées comprises", () => {
    // 17 November 2026 is a Tuesday: yesterday is the Monday of the week, two days ago belongs to the week before.
    const week = weekDays([at(0, 4), at(0, 3), at(1, 10), at(2, 9), at(0, 8, "abandoned")], now);
    expect(week.map((day) => day.positions)).toEqual([10, 15, 0, 0, 0, 0, 0]);
    expect(week.map((day) => day.practised)).toEqual([true, true, false, false, false, false, false]);
  });
});

describe("activeStreak", () => {
  it("compte les jours consécutifs, aujourd'hui compris", () => {
    expect(activeStreak([at(0), at(1), at(2), at(4)], now)).toBe(3);
  });
  it("tient encore quand seul hier compte, et retombe à zéro après un jour sans séance", () => {
    expect(activeStreak([at(1), at(2)], now)).toBe(2);
    expect(activeStreak([at(2), at(3)], now)).toBe(0);
  });
  it("compte une séance quittée, pas un jour sans tentative", () => {
    expect(activeStreak([at(0, 5, "abandoned"), at(1, 0)], now)).toBe(1);
  });
});

describe("dailyGoalLine", () => {
  it("dit ce qu'il reste, puis l'objectif atteint", () => {
    expect(dailyGoalLine(0, 0)).toBe("Encore 10 exercices pour l'objectif du jour.");
    expect(dailyGoalLine(9, 3)).toBe("Encore 1 exercice pour l'objectif du jour · 3 jours d'affilée.");
    expect(dailyGoalLine(9, 1)).toBe("Encore 1 exercice pour l'objectif du jour · série lancée.");
    expect(dailyGoalLine(DAILY_GOAL, 1)).toBe("Objectif du jour atteint.");
    expect(dailyGoalLine(12, 4)).toBe("Objectif du jour atteint · 4 jours d'affilée.");
  });
});
