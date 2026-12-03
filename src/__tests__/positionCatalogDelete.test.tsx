import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PositionCatalog from "../components/PositionCatalog";
import { addPosition, loadPositions, removePosition, restorePosition, type SavedPosition } from "../lib/positionCatalog";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const position: SavedPosition = { id: "p1", fen: "8/8/8/8/8/8/8/K6k w - - 0 1", title: "Étude", subtitle: "", tag: "", savedAt: "2026-11-19T10:00:00Z" };

describe("suppression d'une position du catalogue", () => {
  it("le × appelle onDelete tout de suite (l'annulation passe par le bandeau)", () => {
    const onDelete = vi.fn();
    render(<PositionCatalog positions={[position]} currentFen={null} pieces={{}} onSave={vi.fn()} onUpdate={vi.fn()} onLoad={vi.fn()} activeId={null} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole("button", { name: "Supprimer Étude" }));
    expect(onDelete).toHaveBeenCalledWith("p1");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("restorePosition remet la position à son rang d'origine, une seule fois", () => {
    addPosition("8/8/8/8/8/8/8/K6k w - - 0 1", "A", "", "");
    addPosition("8/8/8/8/8/8/8/K5k1 w - - 0 1", "B", "", "");
    const before = loadPositions();
    const index = before.findIndex((item) => item.title === "A");
    const removed = before[index];
    removePosition(removed.id);
    expect(loadPositions().some((item) => item.id === removed.id)).toBe(false);
    restorePosition(removed, index);
    restorePosition(removed, index);
    expect(loadPositions().map((item) => item.id)).toEqual(before.map((item) => item.id));
  });
});
