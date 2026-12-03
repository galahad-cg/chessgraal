import { DAILY_GOAL, activeStreak, dailyGoalLine, todayPositions } from "../lib/dailyGoal";

const now = new Date(2026, 10, 17, 15, 0);
const at = (daysAgo: number, attempts = 5, status = "completed") => {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  return { startedAt: date.toISOString(), status, attempts, completed: attempts };
};

describe("todayPositions", () => {
  it("additionne les séances terminées d'aujourd'hui seulement", () => {
    expect(todayPositions([at(0, 4), at(0, 3), at(1, 9), at(0, 8, "abandoned")], now)).toBe(7);
    expect(todayPositions([], now)).toBe(0);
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
  it("ignore les séances abandonnées ou sans tentative", () => {
    expect(activeStreak([at(0, 5, "abandoned"), at(1, 0)], now)).toBe(0);
  });
});

describe("dailyGoalLine", () => {
  it("dit ce qu'il reste, puis l'objectif atteint", () => {
    expect(dailyGoalLine(0, 0)).toBe("Encore 10 positions pour l'objectif du jour.");
    expect(dailyGoalLine(9, 3)).toBe("Encore 1 position pour l'objectif du jour · 3 jours d'affilée.");
    expect(dailyGoalLine(DAILY_GOAL, 1)).toBe("Objectif du jour atteint.");
    expect(dailyGoalLine(12, 4)).toBe("Objectif du jour atteint · 4 jours d'affilée.");
  });
});
