// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import SquareKeys from "../components/board/SquareKeys";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

afterEach(cleanup);

const square = (name: string) => screen.getByRole("gridcell", { name: new RegExp(`^${name},`) });

describe("SquareKeys", () => {
  it("names the 64 squares and keeps a single tab stop", () => {
    render(<SquareKeys options={{ id: "review", position: START }} />);
    const cells = screen.getAllByRole("gridcell");
    expect(cells).toHaveLength(64);
    expect(cells.filter((cell) => cell.tabIndex === 0)).toEqual([square("e2")]);
    expect(square("e2").getAttribute("aria-label")).toMatch(/^e2, (pion, Blancs|pawn, White)$/);
  });

  it("moves with the arrows, following the side the board is seen from, without reaching the screen's shortcuts", () => {
    const shortcut = vi.fn();
    window.addEventListener("keydown", shortcut);
    render(<SquareKeys options={{ id: "review", position: START, boardOrientation: "black" }} />);
    square("e7").focus();
    fireEvent.keyDown(square("e7"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(square("e6"));
    fireEvent.keyDown(square("e6"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(square("d6"));
    expect(shortcut).not.toHaveBeenCalled();
    window.removeEventListener("keydown", shortcut);
  });

  it("does what a click on the square does, or what the screen asks for the keyboard", () => {
    const click = vi.fn();
    const keyboard = vi.fn();
    const { rerender } = render(<SquareKeys options={{ id: "review", position: START, onSquareClick: click }} />);
    fireEvent.click(square("e2"));
    expect(click).toHaveBeenCalledWith({ square: "e2", piece: { pieceType: "wP" } });
    expect(screen.getByRole("status").textContent).toContain("e3, e4");
    rerender(<SquareKeys options={{ id: "review", position: START, onSquareClick: click }} onSquare={keyboard} />);
    fireEvent.click(square("e4"));
    expect(keyboard).toHaveBeenCalledWith("e4");
    expect(click).toHaveBeenCalledTimes(1);
  });
});
