import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ReviewSummary from "../components/review/ReviewSummary";
import EvaluationChart from "../components/review/EvaluationChart";
import { getActiveLanguage, setActiveLanguage, tr, translate } from "../i18n";
import { en } from "../i18n/en";
import { fr } from "../i18n/fr";

afterEach(() => setActiveLanguage("fr"));

describe("revue en anglais", () => {
  it("le Résumé est en anglais", () => {
    setActiveLanguage("en");
    render(<ReviewSummary moves={[]} whiteName="Alice" blackName="Bob" playerColor="b" criticalCount={0} tacticalCount={0} depth={15} />);
    const table = screen.getByRole("table", { name: "Move breakdown" });
    const headers = within(table).getAllByRole("columnheader").map((header) => header.textContent);
    expect(headers.join("|")).toMatch(/Classification/);
    expect(headers.join("|")).toMatch(/Bob.*Black/);
    expect(screen.getByTitle("Analysed at depth 15")).toBeTruthy();
    expect(screen.getByText("Critical moments")).toBeTruthy();
    expect(screen.getByText("Tactical motifs")).toBeTruthy();
    expect(screen.getAllByText("not reached", { exact: false }).length).toBe(3);
  });

  it("reste identique en français", () => {
    render(<ReviewSummary moves={[]} whiteName="Alice" blackName="Bob" playerColor="b" criticalCount={0} tacticalCount={0} />);
    expect(screen.getByRole("table", { name: "Répartition des coups" })).toBeTruthy();
    expect(screen.getByText("Moments critiques")).toBeTruthy();
  });

  it("le graphique de l'évaluation est en anglais", () => {
    setActiveLanguage("en");
    const { container } = render(<EvaluationChart scores={[0, 0.4, -0.2, 0.1]} index={1} onSelect={() => undefined} />);
    expect(container.querySelector('[aria-label="Evaluation graph of the game"]')).toBeTruthy();
    expect(screen.getByText("Start")).toBeTruthy();
  });

  it("les messages d'analyse ont leurs paramètres dans les deux langues", () => {
    expect(translate("fr", "an.bulkFailedError", { n: 2, games: "x" })).toBe("Analyse terminée avec 2 échec(s) : x.");
    expect(translate("en", "an.bulkFailedError", { n: 2, games: "x" })).toBe("Analysis finished with 2 failure(s): x.");
    setActiveLanguage("en");
    expect(getActiveLanguage()).toBe("en");
    expect(tr("an.gameFailure", { white: "A", black: "B", failure: "boom" })).toBe("A v B: boom");
    expect(tr("an.positions", { cached: 3, engines: tr("an.engineMany", { n: 2 }) })).toBe("Analysing positions · 3 cached · 2 engines");
  });

  it("chaque clé rv.* et an.* existe dans les deux langues", () => {
    const keys = Object.keys(fr).filter((key) => key.startsWith("rv.") || key.startsWith("an."));
    expect(keys.length).toBeGreaterThan(90);
    for (const key of keys) expect(en[key as keyof typeof en], key).toBeTruthy();
  });
});
