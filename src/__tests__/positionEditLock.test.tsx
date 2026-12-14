import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import PositionView from "../components/PositionView";
import { SettingsContext } from "../hooks/useSettings";
import { loadReviewSettings } from "../lib/reviewSettings";
import { START_FEN } from "../lib/fenEditor";

vi.mock("../lib/stockfish", () => ({ StockfishEngine: class { evaluate() { return new Promise(() => {}); } terminate() {} cancel() {} } }));

describe("PositionView: editing after a variation", () => {
  it("frees the board when the variation was stepped back to its first position", () => {
    localStorage.setItem("chessgraal-candidate-lines-v1", JSON.stringify([[`${START_FEN}|10`, [{ scoreCp: 30, mate: null, depth: 10, pv: ["e2e4", "e7e5"] }]]]));
    const { container } = render(<SettingsContext.Provider value={{ ...loadReviewSettings(), showTips: false, coachStyle: "merlin" }}><PositionView depth={10} playBoardSound={() => {}} /></SettingsContext.Provider>);
    const square = (name: string) => container.querySelector(`[data-square="${name}"]`) as HTMLElement;
    const piece = (name: string) => square(name).querySelector("svg, [data-piece]");

    // The move of the first line opens its variation; one step back stays inside it.
    fireEvent.click(square("e2"));
    fireEvent.click(square("e4"));
    expect(piece("e2")).toBeNull();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(piece("e2")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Édition" }));
    fireEvent.click(screen.getByRole("button", { name: /^Gomme/ }));
    fireEvent.click(square("e2"));
    expect(piece("e2")).toBeNull();
  });
});
