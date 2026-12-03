import { fireEvent, render, screen } from "@testing-library/react";
import DiagnosticPanel from "../components/training/DiagnosticPanel";
import type { Diagnosis, Weakness } from "../lib/diagnostic";

const weakness = (id: Weakness["id"], title: string): Weakness => ({
  id, tier: 3, tierLabel: "P3 · Principes", title, summary: `Résumé ${id}`, status: "recurrent", occurrences: 4, games: 3, perGame: 1.3,
  examples: [], rule: "Règle.", drill: "Exercice.",
});

const diagnosis: Diagnosis = {
  playerName: "Adv", status: "ok", analyzedGames: 6, analyzedMoves: 200, accuracy: 70, blundersPerGame: 1, mistakesPerGame: 1, inaccuraciesPerGame: 1,
  weaknesses: [weakness("opening", "Erreurs d'ouverture"), weakness("endgame", "Erreurs en finale")],
  phases: [], conversion: { reached: 0, converted: 0, unknownResult: 0 }, gamesWithoutBlunder: 0, strengths: [], trend: null, protocol: [],
};

const renderPanel = (props: { openingCost?: string | null; theoryExit?: string | null; endgameCost?: string | null }) =>
  render(<DiagnosticPanel diagnosis={diagnosis} busy={false} onOpenMove={() => undefined} {...props} />);

describe("lignes d'ouverture et de finale du Diagnostic", () => {
  it("affiche le coût, la sortie de théorie et le coût de finale sous leur faiblesse", () => {
    renderPanel({
      openingCost: "Ta Défense Philidor te coûte 0,6 pion en moyenne",
      theoryExit: "Ta Partie italienne : tu quittes la théorie par une erreur dans 2 parties sur 3, au coup 4.",
      endgameCost: "Ta finale de tours te coûte 0,9 pion en moyenne",
    });
    const opening = screen.getByRole("heading", { name: /Erreurs d'ouverture/ }).closest("article")!;
    expect(opening.textContent).toContain("Ta Défense Philidor te coûte 0,6 pion en moyenne");
    expect(opening.textContent).toContain("Progression › Mes ouvertures");
    expect(opening.textContent).toContain("tu quittes la théorie par une erreur dans 2 parties sur 3");
    expect(opening.textContent).not.toContain("finale de tours");
  });

  it("affiche le coût de finale quand la finale est la priorité", () => {
    render(<DiagnosticPanel diagnosis={{ ...diagnosis, weaknesses: [weakness("endgame", "Erreurs en finale")] }} busy={false} onOpenMove={() => undefined} endgameCost="Ta finale de tours te coûte 0,9 pion en moyenne" />);
    const endgame = screen.getByRole("heading", { name: /Erreurs en finale/ }).closest("article")!;
    expect(endgame.textContent).toContain("Ta finale de tours te coûte 0,9 pion en moyenne");
    expect(endgame.textContent).toContain("Progression › Mes finales");
  });

  it("met en avant une seule priorité avec son bouton d'entraînement", () => {
    const onTrain = vi.fn();
    render(<DiagnosticPanel diagnosis={diagnosis} busy={false} trainCount={4} onTrain={onTrain} onOpenMove={() => undefined} />);
    expect(screen.getByText("70 %")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /S’entraîner · 4/ }));
    expect(onTrain).toHaveBeenCalledWith("opening");
    expect(document.body.textContent).not.toContain("Erreurs en finale");
    expect(document.querySelector("details")).toBeNull();
  });

  it("montre une seule vue à la fois, sans volet", () => {
    const views = [
      { id: "a", label: "Ouvertures", content: <p>Contenu A</p> },
      { id: "b", label: "Finales", content: <p>Contenu B</p> },
    ];
    render(<DiagnosticPanel diagnosis={diagnosis} busy={false} onOpenMove={() => undefined} views={views} />);
    expect(screen.getByText("Contenu A")).toBeTruthy();
    expect(screen.queryByText("Contenu B")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Finales" }));
    expect(screen.getByText("Contenu B")).toBeTruthy();
    expect(screen.queryByText("Contenu A")).toBeNull();
    expect(document.querySelector("details")).toBeNull();
  });

  it("n'ajoute rien sans ces lignes", () => {
    renderPanel({});
    expect(document.body.textContent).not.toContain("te coûte");
    expect(document.body.textContent).not.toContain("quittes la théorie");
  });
});
