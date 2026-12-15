import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReviewMove } from "../lib/types";
import ReviewSummary from "../components/review/ReviewSummary";

function headers(playerColor: "w" | "b") {
  render(<ReviewSummary moves={[]} whiteName="Alice" blackName="Bob" playerColor={playerColor} criticalCount={0} tacticalCount={0} />);
  const table = screen.getByRole("table", { name: "Répartition des coups" });
  return within(table).getAllByRole("columnheader").map((header) => header.textContent);
}

describe("ReviewSummary : ordre des colonnes", () => {
  it("met les Blancs en premier par défaut", () => {
    const names = headers("w").filter((text) => text?.includes("Alice") || text?.includes("Bob"));
    expect(names[0]).toContain("Alice");
    expect(names[1]).toContain("Bob");
  });

  it("met le joueur suivi en premier quand il a les Noirs", () => {
    const names = headers("b").filter((text) => text?.includes("Alice") || text?.includes("Bob"));
    expect(names[0]).toContain("Bob");
    expect(names[0]).toContain("Noirs");
    expect(names[1]).toContain("Alice");
  });
});

describe("ReviewSummary : sobriété", () => {
  const blunder = {
    ply: 29, moveNumber: 15, color: "w", san: "Nxd5", uci: "c3d5", fenBefore: "", fenAfter: "", cpLoss: 800,
    classification: "blunder", evalBefore: 20, evalAfterForMover: -800, bestSan: "Qe2", bestUci: "d1e2", pv: [], tacticalMotifs: [],
  } as unknown as ReviewMove;

  it("n'affiche ni Galahad ni lien vers le tournant", () => {
    const { container } = render(<ReviewSummary moves={[blunder]} whiteName="A" blackName="B" playerColor="w" criticalCount={1} tacticalCount={0} />);
    expect(screen.queryByRole("button", { name: "Voir ce coup sur l'échiquier" })).toBeNull();
    expect(container.querySelector(".coach-chat")).toBeNull();
  });
});

describe("ReviewSummary : profondeur d'analyse", () => {
  it("indique la profondeur quand elle est connue, rien pour une analyse ancienne", () => {
    const { rerender } = render(<ReviewSummary moves={[]} whiteName="A" blackName="B" playerColor="w" criticalCount={0} tacticalCount={0} depth={15} />);
    expect(screen.getByTitle("Analysé à la profondeur 15")).toBeTruthy();
    rerender(<ReviewSummary moves={[]} whiteName="A" blackName="B" playerColor="w" criticalCount={0} tacticalCount={0} />);
    expect(screen.queryByTitle(/profondeur/)).toBeNull();
  });
});

describe("ReviewSummary : compte cliquable", () => {
  const move = (ply: number, color: "w" | "b", classification: string) => ({
    ply, moveNumber: Math.ceil(ply / 2), color, san: "e4", uci: "e2e4", fenBefore: "", fenAfter: "", cpLoss: classification === "blunder" ? 800 : 0,
    classification, evalBefore: 20, evalAfterForMover: 20, bestSan: "e4", bestUci: "e2e4", pv: [], tacticalMotifs: [],
  }) as unknown as ReviewMove;
  const moves = [move(1, "w", "best"), move(2, "b", "blunder"), move(3, "w", "blunder"), move(4, "b", "best"), move(5, "w", "blunder"), move(6, "b", "blunder")];

  it("ouvre le premier coup de ce joueur et de cette classe", () => {
    const onSelectMove = vi.fn();
    render(<ReviewSummary moves={moves} whiteName="A" blackName="B" playerColor="w" criticalCount={0} tacticalCount={0} onSelectMove={onSelectMove} />);
    const row = within(screen.getByRole("table", { name: "Répartition des coups" })).getByRole("row", { name: /Gaffe/ });
    const [whites, blacks] = within(row).getAllByRole("button");
    expect(whites.textContent).toBe("2");
    fireEvent.click(whites);
    expect(onSelectMove).toHaveBeenLastCalledWith(3);
    fireEvent.click(blacks);
    expect(onSelectMove).toHaveBeenLastCalledWith(2);
  });

  it("laisse un compte nul sans bouton, et tout en texte sans rappel", () => {
    const { container } = render(<ReviewSummary moves={moves} whiteName="A" blackName="B" playerColor="w" criticalCount={0} tacticalCount={0} onSelectMove={() => undefined} />);
    const row = within(screen.getByRole("table", { name: "Répartition des coups" })).getByRole("row", { name: /Imprécision/ });
    expect(within(row).queryAllByRole("button")).toHaveLength(0);
    expect(container.querySelectorAll(".summary-count").length).toBeGreaterThan(0);
  });

  it("n'affiche aucun bouton sans rappel", () => {
    const { container } = render(<ReviewSummary moves={moves} whiteName="A" blackName="B" playerColor="w" criticalCount={0} tacticalCount={0} />);
    expect(container.querySelector(".summary-count")).toBeNull();
  });
});
