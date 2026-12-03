import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ARROW_GESTURE_CANCEL, useStuckPieceGuard } from "../lib/useStuckPieceGuard";

function Probe({ onKey }: { onKey: (key: number) => void }) {
  onKey(useStuckPieceGuard());
  return null;
}

function addPiece(style: string) {
  const piece = document.createElement("div");
  piece.setAttribute("data-piece", "wN");
  piece.setAttribute("style", style);
  document.body.appendChild(piece);
  return piece;
}

describe("useStuckPieceGuard", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ""; });

  function endGesture(onKey: (key: number) => void) {
    render(<Probe onKey={onKey} />);
    act(() => { window.dispatchEvent(new Event("touchend")); vi.advanceTimersByTime(400); });
  }

  it("renvoie une nouvelle clé quand une pièce reste transparente après un geste", () => {
    addPiece("opacity: 0; cursor: grab;");
    const keys: number[] = [];
    endGesture((key) => keys.push(key));
    expect(keys.at(-1)).toBe(1);
  });

  it("renvoie aussi une nouvelle clé pour une pièce restée masquée", () => {
    addPiece("visibility: hidden;");
    const keys: number[] = [];
    endGesture((key) => keys.push(key));
    expect(keys.at(-1)).toBe(1);
  });

  it("ne touche à rien quand toutes les pièces sont visibles", () => {
    addPiece("cursor: grab;");
    const keys: number[] = [];
    endGesture((key) => keys.push(key));
    expect(keys.at(-1)).toBe(0);
  });

  it("ignore le touchcancel synthétique du tracé de flèche au doigt", () => {
    addPiece("opacity: 0; cursor: grab;");
    const keys: number[] = [];
    render(<Probe onKey={(key) => keys.push(key)} />);
    act(() => { window.dispatchEvent(new CustomEvent("touchcancel", { detail: ARROW_GESTURE_CANCEL })); vi.advanceTimersByTime(400); });
    expect(keys.at(-1)).toBe(0);
  });

  it("attend que le doigt soit levé avant de contrôler", () => {
    addPiece("opacity: 0; cursor: grab;");
    const keys: number[] = [];
    render(<Probe onKey={(key) => keys.push(key)} />);
    act(() => { window.dispatchEvent(new Event("touchstart")); window.dispatchEvent(new Event("mouseup")); vi.advanceTimersByTime(1200); });
    expect(keys.at(-1)).toBe(0);
    act(() => { window.dispatchEvent(new Event("touchend")); vi.advanceTimersByTime(400); });
    expect(keys.at(-1)).toBe(1);
  });

  it("attend la fin d'un glisser en cours (pièce en main à l'écran)", () => {
    addPiece("opacity: 0; cursor: grab;");
    addPiece("cursor: grabbing;");
    const keys: number[] = [];
    endGesture((key) => keys.push(key));
    expect(keys.at(-1)).toBe(0);
  });
});
