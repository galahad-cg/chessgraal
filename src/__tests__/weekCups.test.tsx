import { fireEvent, render, screen } from "@testing-library/react";
import WeekRecapDialog from "../components/training/WeekRecapDialog";
import WeekCard, { CupShelf } from "../components/training/WeekCard";
import { dayKey, weekDays } from "../lib/dailyGoal";
import { cupFor, markRecapSeen, nextStep, pastWeeks, readRecapSeen, recapDue } from "../lib/weekCups";

// 17 November 2026 is a Tuesday; the week before runs from Monday 9 to Sunday 15.
const now = new Date(2026, 10, 17, 15, 0);
const on = (day: number, done = 10) => ({ completedAt: new Date(2026, 10, day, 12).toISOString(), status: "completed", attempts: done, completed: done });

beforeEach(() => localStorage.clear());

describe("cups", () => {
  it("gives plastic on the first day, bronze at 3, silver at 5, gold at 6, platinum at 7", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(cupFor)).toEqual([null, "plastic", "plastic", "bronze", "bronze", "silver", "gold", "platinum"]);
    expect([0, 1, 3, 5, 6, 7].map((days) => nextStep(days)?.cup ?? null)).toEqual(["plastic", "bronze", "silver", "gold", "platinum", null]);
  });
  it("counts the days at the goal of each past week, oldest first, without the current one", () => {
    const weeks = pastWeeks([on(16), on(9), on(10), on(12), on(13, 9), on(8)], now);
    expect(weeks.map((week) => week.days)).toEqual([0, 0, 0, 0, 0, 1, 3]);
    expect(dayKey(weeks[6].monday)).toBe("2026-11-09");
  });
});

describe("weekly recap", () => {
  const last = { monday: new Date(2026, 10, 9, 12), days: 2 };
  it("is due once, and not after a week without a day at the goal", () => {
    expect(recapDue(last, readRecapSeen())).toBe(last);
    markRecapSeen(last);
    expect(recapDue(last, readRecapSeen())).toBeNull();
    expect(recapDue({ ...last, days: 0 }, null)).toBeNull();
    expect(recapDue(undefined, null)).toBeNull();
  });
  it("names the cup won, from the first day", () => {
    const onClose = vi.fn();
    const { rerender } = render(<WeekRecapDialog week={{ ...last, days: 5 }} onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: "Coupe d’argent" })).toHaveAccessibleDescription("5 jours réussis la semaine dernière");
    rerender(<WeekRecapDialog week={last} onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: "Coupe en plastique" })).toHaveAccessibleDescription("2 jours réussis la semaine dernière");
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("week card", () => {
  it("shows no shelf before the first cup", () => {
    const { container, rerender } = render(<CupShelf weeks={[{ monday: now, days: 0 }]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<CupShelf weeks={[{ monday: now, days: 7 }]} />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Coupe de platine, 7 jours réussis");
  });
  it("says what is left today, then the days to the next cup", () => {
    vi.useFakeTimers({ now });
    const card = (sessions: Parameters<typeof weekDays>[0], done: number) => <WeekCard week={weekDays(sessions)} dayPositions={done} weeks={[]} />;
    const { rerender } = render(card([on(17, 9)], 9));
    expect(screen.getByRole("status")).toHaveTextContent("Encore 1 exercice aujourd’hui");
    rerender(card([on(16), on(17)], 10));
    expect(screen.getByRole("status")).toHaveTextContent("Objectif du jour atteint, encore 1 jour pour le bronze");
    vi.useRealTimers();
  });
});
