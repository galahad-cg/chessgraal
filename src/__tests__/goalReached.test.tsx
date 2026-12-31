import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SessionSummaryDialog from "../components/training/SessionSummaryDialog";
import { PlayCard } from "../components/training/TrainingCards";
import { StreakHeading } from "../components/training/WeekCard";
import { weekDays } from "../lib/dailyGoal";

beforeEach(() => localStorage.clear());

describe("what is done today", () => {
  it("states the result of a card already done, with nothing left to click", () => {
    const card = (state?: "solved" | "failed") => <PlayCard title="Thème du jour" details="Mat" picture={null} state={state} onStart={vi.fn()} />;
    const { container, rerender } = render(card("solved"));
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector(".play-card")).toHaveTextContent("Thème du jour");
    rerender(card("failed"));
    expect(screen.getByRole("button")).toBeEnabled();
  });

  it("puts the seal on today only once the goal is reached", () => {
    const { container, rerender } = render(<StreakHeading week={weekDays([])} dayPositions={9} />);
    expect(container.querySelector(".done-seal")).toBeNull();
    rerender(<StreakHeading week={weekDays([])} dayPositions={10} />);
    expect(container.querySelector("li[aria-current] .done-seal")).toBeInTheDocument();
  });

  it("names the daily goal above the cup of the day, not above one won earlier", () => {
    const record = { id: "a", startedAt: "2026-12-30T10:00:00Z", completedAt: "2026-12-30T10:05:00Z", status: "completed" as const, planned: 10, completed: 10, attempts: 10, successes: 10, durationSeconds: 300 };
    const { rerender } = render(<SessionSummaryDialog record={record} cup="wood" goalReached onClose={vi.fn()} />);
    expect(screen.getByText("OBJECTIF DU JOUR ATTEINT")).toBeInTheDocument();
    rerender(<SessionSummaryDialog record={record} cup="wood" onClose={vi.fn()} />);
    expect(screen.getByText("SÉANCE TERMINÉE")).toBeInTheDocument();
  });
});
