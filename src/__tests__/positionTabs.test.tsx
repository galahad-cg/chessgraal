import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import PositionView from "../components/PositionView";
import { SettingsContext } from "../hooks/useSettings";
import { loadReviewSettings } from "../lib/reviewSettings";
import { START_FEN } from "../lib/fenEditor";
import { openPositionSession, positionSession } from "../lib/positionSession";

const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

vi.mock("../lib/stockfish", () => ({ StockfishEngine: class { evaluate() { return new Promise(() => {}); } terminate() {} cancel() {} } }));

const view = () => render(<SettingsContext.Provider value={loadReviewSettings()}><PositionView depth={10} playBoardSound={() => {}} /></SettingsContext.Provider>);

describe("PositionView : onglets Exploration / Édition", () => {
  it("l'édition porte les outils de pose, l'exploration l'analyse, et on passe de l'un à l'autre", () => {
    view();
    // When the screen opens, the exploration is the active one.
    expect(screen.getByRole("tab", { name: "Exploration" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.getByText("Analyse Stockfish")).toBeTruthy();
    expect(screen.getByText("Galahad")).toBeTruthy();
    expect(screen.queryAllByRole("group", { name: /Pièces à poser/ })).toHaveLength(0);

    fireEvent.click(screen.getByRole("tab", { name: "Édition" }));
    expect(screen.getAllByRole("group", { name: /Pièces à poser/ })).toHaveLength(2);
    expect(screen.queryByText("Analyse Stockfish")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Exploration" }));
    expect(screen.queryAllByRole("group", { name: /Pièces à poser/ })).toHaveLength(0);
  });

  it("le plateau porte les bandeaux Blancs / Noirs et le clic droit colore une case en rouge", () => {
    const { container } = view();
    expect(screen.getByText("Noirs")).toBeTruthy();
    expect(screen.getByText("Blancs")).toBeTruthy();
    const square = container.querySelector('[data-square="e4"]') as HTMLElement;
    fireEvent.contextMenu(square);
    expect(container.innerHTML).toContain("196, 73, 61");
    fireEvent.click(square);
    expect(container.innerHTML).not.toContain("196, 73, 61");
  });

  it("en Édition, le clic droit retire la pièce de la case au lieu de la colorer en rouge", () => {
    const { container } = view();
    fireEvent.click(screen.getByRole("tab", { name: "Édition" }));
    const square = () => container.querySelector('[data-square="e2"]') as HTMLElement;
    expect(square().querySelector("svg, [data-piece]")).toBeTruthy();
    fireEvent.contextMenu(square());
    expect(square().querySelector("svg, [data-piece]")).toBeNull();
    expect(container.innerHTML).not.toContain("196, 73, 61");
    // The screen's state survives from one render to the next (module): we restore the starting position and the exploration for the following tests.
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Position de départ" }));
    fireEvent.click(screen.getByRole("tab", { name: "Exploration" }));
  });

  it("greys “Recommencer” at the start of the line, and goes back there after a move", () => {
    Object.assign(positionSession, { text: AFTER_E4, history: [], lead: [] });
    const first = view();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.getByRole("button", { name: "Recommencer" })).toBeDisabled();
    first.unmount();
    Object.assign(positionSession, { history: [START_FEN] });
    view();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Recommencer" }));
    expect(positionSession.text).toBe(START_FEN);
  });

  it("offers “Position de départ” in exploration, on a fresh line", () => {
    openPositionSession(AFTER_E4, false, [START_FEN]);
    view();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Position de départ" }));
    expect(positionSession).toMatchObject({ text: START_FEN, history: [], lead: [] });
  });

  it("FEN invalide : l'exploration est indisponible", () => {
    view();
    fireEvent.click(screen.getByRole("tab", { name: "Édition" }));
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.change(screen.getByLabelText("Position au format FEN"), { target: { value: "n'importe quoi" } });
    expect(screen.getByRole("tab", { name: "Exploration" })).toBeDisabled();
  });
});
