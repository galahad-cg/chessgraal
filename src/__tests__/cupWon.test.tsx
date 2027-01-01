import { fireEvent, render, screen } from "@testing-library/react";
import SessionSummaryDialog from "../components/training/SessionSummaryDialog";
import { CupWonDialog } from "../components/training/WeekRecapDialog";
import { weekDays } from "../lib/dailyGoal";
import { cupLine, cupWon, markCupSeen, readCupSeen } from "../lib/weekCups";

// 17 November 2026 is a Tuesday.
const at = (day: number) => new Date(2026, 10, day, 15);
const week = (days: number[], now: number) => weekDays(days.map((day) => ({ completedAt: at(day).toISOString(), status: "completed", attempts: 10, completed: 10 })), at(now));

beforeEach(() => localStorage.clear());

describe("cup won", () => {
  it("is announced once, then again for a better one or another week", () => {
    expect(cupWon(week([], 16), null)).toBeNull();
    expect(cupWon(week([16], 16), readCupSeen())).toBe("plastic");
    markCupSeen(week([16], 16), "plastic");
    expect(cupWon(week([16], 17), readCupSeen())).toBeNull();
    expect(cupWon(week([16, 17], 17), readCupSeen())).toBe("wood");
    expect(cupWon(week([23], 23), readCupSeen())).toBe("plastic");
  });
  it("counts the days reached this week", () => {
    expect(cupLine(week([16], 16))).toBe("Objectif atteint 1 jour sur 7");
    expect(cupLine(week([21, 22], 22))).toBe("Objectif atteint 2 jours sur 7");
  });
  it("takes the place of the gauge in the session's summary", () => {
    const record = { id: "s", startedAt: "", completedAt: "", status: "completed", planned: 10, completed: 10, attempts: 10, successes: 8, durationSeconds: 46 } as const;
    const onClose = vi.fn();
    render(<SessionSummaryDialog record={record} cup="plastic" onClose={onClose} />);
    fireEvent.click(screen.getByRole("dialog").parentElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Fermer le bilan" })).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Coupe en plastique gagnée !" })).toHaveTextContent("10/10 exercices · 80 % de réussite · 46 s");
    expect(screen.queryByRole("img", { name: /Réussite/ })).toBeNull();
  });
  it("shows in its own window outside a session", () => {
    const onClose = vi.fn();
    render(<CupWonDialog cup="bronze" week={week([16, 17, 18], 18)} onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: "Coupe de bronze gagnée !" })).toHaveAccessibleDescription(/Objectif atteint 3 jours sur 7/);
    fireEvent.click(screen.getByRole("dialog").parentElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalled();
  });
});
