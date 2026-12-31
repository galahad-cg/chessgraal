import { fireEvent, render, screen } from "@testing-library/react";
import WeekRecapDialog from "../components/training/WeekRecapDialog";
import WeekCard, { CupShelf } from "../components/training/WeekCard";
import { dayKey, weekDays } from "../lib/dailyGoal";
import { cupFor, markRecapSeen, nextCup, pastWeeks, readRecapSeen, recapDue } from "../lib/weekCups";

// 17 November 2026 is a Tuesday; the week before runs from Monday 9 to Sunday 15.
const now = new Date(2026, 10, 17, 15, 0);
const on = (day: number, done = 10) => ({ completedAt: new Date(2026, 10, day, 12).toISOString(), status: "completed", attempts: done, completed: done });

beforeEach(() => localStorage.clear());

describe("cups", () => {
  it("gives one more step every day, from plastic to diamond", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(cupFor)).toEqual([null, "plastic", "wood", "bronze", "silver", "gold", "platinum", "diamond"]);
  });
  it("announces the next cup only while it can still be won", () => {
    const week = (reached: number) => Array.from({ length: 7 }, (_, index) => ({ date: new Date(2026, 10, 16 + index), positions: index < reached ? 10 : 0, practised: index < reached }));
    const day = (index: number) => new Date(2026, 10, 16 + index, 12);
    expect(nextCup(week(0), day(0))).toBeNull();
    expect(nextCup(week(1), day(0))).toBe("wood");
    expect(nextCup(week(6), day(6))).toBe("diamond");
    expect(nextCup(week(7), day(6))).toBeNull();
    const sundayDone = week(3).map((entry, index) => index === 6 ? { ...entry, positions: 10 } : entry);
    expect(nextCup(sundayDone, day(6))).toBeNull();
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
    const { rerender } = render(<WeekRecapDialog week={{ ...last, days: 4 }} onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: "Coupe d’argent" })).toHaveAccessibleDescription("La semaine dernière : 4 jours sur 7");
    rerender(<WeekRecapDialog week={last} onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: "Coupe en bois" })).toHaveAccessibleDescription("La semaine dernière : 2 jours sur 7");
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("week card", () => {
  it("shows no shelf before the first cup", () => {
    const { container, rerender } = render(<CupShelf weeks={[{ monday: now, days: 0 }]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<CupShelf weeks={[{ monday: now, days: 7 }]} />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Coupe de diamant, objectif atteint 7 jours sur 7");
  });
  it("starts the shelf at the first cup and keeps the empty weeks after it", () => {
    const weeks = [0, 0, 0, 1, 0, 4].map((days, index) => ({ monday: new Date(2026, 9, 5 + 7 * index, 12), days }));
    render(<CupShelf weeks={weeks} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("3 dernières semaines")).toBeInTheDocument();
  });
  it("shows the next cup as a bare shadow, without its relief, its material or its name", () => {
    vi.useFakeTimers({ now });
    const { container } = render(<WeekCard week={weekDays([on(16)])} dayPositions={0} weeks={[]} />);
    expect(container.querySelector(".training-streak-next [data-metal=none]")).toBeInTheDocument();
    expect(container.querySelector(".training-streak-next .metal-light")).toBeNull();
    expect(container.querySelector("[data-metal=wood]")).toBeNull();
    expect(screen.getByRole("heading")).toHaveTextContent("Coupe en plastique");
    expect(screen.getByRole("heading")).not.toHaveTextContent("bois");
    vi.useRealTimers();
  });
  it("says what is left today, then that the goal is reached", () => {
    vi.useFakeTimers({ now });
    const card = (sessions: Parameters<typeof weekDays>[0], done: number) => <WeekCard week={weekDays(sessions)} dayPositions={done} weeks={[]} />;
    const { rerender } = render(card([on(17, 9)], 9));
    expect(screen.getByRole("status")).toHaveTextContent("Encore 1 exercice aujourd’hui");
    rerender(card([on(16), on(17)], 10));
    expect(screen.getByRole("status")).toHaveTextContent(/^Objectif du jour atteint$/);
    vi.useRealTimers();
  });
});
