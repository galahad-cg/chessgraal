import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ThemeExercises from "../components/training/ThemeExercises";
import type { PracticeItem } from "../lib/trainingQueue";
import type { ReviewMove } from "../lib/types";

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

/** A quiet best move with no tactic to name. */
const quiet = (fenBefore: string, ply: number, bestUci: string, bestSan: string): PracticeItem => ({
  id: `${ply}`,
  title: "Coup",
  move: { ply, moveNumber: Math.ceil(ply / 2), color: "w", san: "a3", uci: "a2a3", fenBefore, fenAfter: fenBefore, evalBefore: 20, evalBeforeMate: null, evalAfterForMover: -60, evalAfterMate: null, cpLoss: 80, classification: "inaccuracy", bestUci, bestSan, pv: [bestUci] } as unknown as ReviewMove,
} as unknown as PracticeItem);

const opening = quiet("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", 3, "g1f3", "Nf3");
const middlegame = quiet("r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 14", 27, "h2h3", "h3");
const endgame = quiet("8/5k2/8/8/8/8/P4K2/8 w - - 0 50", 99, "f2e3", "Ke3");

it("sorts the exercises without a tactic by phase, each with its icon, and starts a named session", () => {
  const onStart = vi.fn();
  const { container } = render(<ThemeExercises items={[endgame, middlegame, opening]} medals={{}} busy={false} onStart={onStart} onOpen={() => undefined} />);
  expect([...container.querySelectorAll(".theme-group-titles strong")].map((title) => title.textContent)).toEqual(["Ouverture", "Milieu de partie", "Finale"]);
  expect(screen.getAllByText("Sans thème tactique reconnu")).toHaveLength(1);
  expect(container.querySelectorAll(".theme-group-head .theme-picture svg")).toHaveLength(3);
  expect(container.querySelector("i.medal")).toBeNull();
  // Only the endgame has a medal in the puzzles: the other phases follow the overall level.
  for (const label of ["Ouverture", "Milieu de partie", "Finale"]) {
    fireEvent.click(screen.getByText(label));
    fireEvent.click(screen.getByRole("button", { name: /Séance/ }));
  }
  expect(onStart.mock.calls).toEqual([[[opening], "Ouverture", undefined], [[middlegame], "Milieu de partie", undefined], [[endgame], "Finale", "endgame"]]);
  // The open theme is remembered for the session: closed again for the next test.
  fireEvent.click(screen.getByText("Finale"));
});

it("folds the whole list back, even with a theme open further down", () => {
  // Three phases and three tactics: enough themes for the list to be cut.
  const mate = { ...quiet(opening.move!.fenBefore, 5, "g1f3", "Nf3") };
  mate.move = { ...mate.move!, evalBeforeMate: 1 };
  const hanging = quiet("4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 30", 59, "c3d5", "Nxd5");
  const fork = quiet("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 30", 61, "d5c7", "Nc7+");
  const { container } = render(<ThemeExercises items={[mate, hanging, fork, opening, middlegame, endgame]} medals={{}} busy={false} onStart={() => undefined} onOpen={() => undefined} />);
  const titles = () => container.querySelectorAll(".theme-group").length;
  expect(titles()).toBe(3);
  fireEvent.click(screen.getByRole("button", { name: /Tous les thèmes/ }));
  expect(titles()).toBeGreaterThan(4);
  fireEvent.click(screen.getByText("Finale"));
  const fold = screen.getByRole("button", { name: "Réduire la liste" });
  expect(fold.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(fold);
  expect(titles()).toBe(3);
  expect(screen.getByRole("button", { name: /Tous les thèmes/ })).toBeTruthy();
});
