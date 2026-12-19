import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import PositionView from "../components/PositionView";
import { SettingsContext } from "../hooks/useSettings";
import { loadReviewSettings } from "../lib/reviewSettings";

vi.mock("../lib/stockfish", () => ({ StockfishEngine: class { evaluate() { return new Promise(() => {}); } terminate() {} cancel() {} } }));

const AFTER_D4 = "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1";

describe("PositionView: moves table of an open variation", () => {
  it("starts from the first move played, as the copied PGN does, and jumps back before the variation", () => {
    localStorage.setItem("chessgraal-candidate-lines-v1", JSON.stringify([[`${AFTER_D4}|10`, [{ scoreCp: 30, mate: null, depth: 10, pv: ["d7d5", "c2c4", "e7e6"] }]]]));
    const { container } = render(<SettingsContext.Provider value={loadReviewSettings()}><PositionView depth={10} playBoardSound={() => {}} /></SettingsContext.Provider>);
    const square = (name: string) => container.querySelector(`[data-square="${name}"]`) as HTMLElement;
    const piece = (name: string) => square(name).querySelector("svg, [data-piece]");

    // 1.d4 is played by hand, then 1…d5, the first line's move, opens its variation.
    fireEvent.click(square("d2"));
    fireEvent.click(square("d4"));
    fireEvent.click(square("d7"));
    fireEvent.click(square("d5"));
    const table = within(screen.getByLabelText("Coups de l'exploration"));
    for (const san of ["d4", "d5", "c4", "e6"]) expect(table.getByRole("button", { name: new RegExp(`^${san}`) })).toBeTruthy();

    fireEvent.click(table.getByRole("button", { name: /^d4/ }));
    expect(piece("d4")).toBeTruthy();
    expect(piece("d7")).toBeTruthy();
    expect(piece("d5")).toBeNull();
  });
});
