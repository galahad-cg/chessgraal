import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
