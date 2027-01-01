import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import SessionSummaryDialog, { sessionTitle } from "../components/training/SessionSummaryDialog";
import type { SessionRecord } from "../components/training/trainingSessions";

afterEach(cleanup);

const record: SessionRecord = { id: "s", startedAt: "2026-11-19T10:00:00Z", completedAt: "2026-11-19T10:01:00Z", status: "completed", planned: 2, completed: 2, attempts: 3, successes: 2, durationSeconds: 46 };

describe("bilan de fin de séance en fenêtre", () => {
  it("affiche le bilan et se ferme par le bouton, Échap ou le fond", () => {
    const onClose = vi.fn();
    render(<SessionSummaryDialog record={record} onClose={onClose}><button type="button">Rejouer</button></SessionSummaryDialog>);
    expect(screen.getByRole("dialog", { name: "Tu progresses !" })).toBeTruthy();
    expect(screen.getByText(/2\/2 exercices · 46 s/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rejouer" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fermer le bilan" }));
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("dialog").parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("leaves only the medals' button when medals follow", () => {
    const onClose = vi.fn();
    render(<SessionSummaryDialog record={record} medalsNext onClose={onClose}><button type="button">Voir ma médaille</button></SessionSummaryDialog>);
    fireEvent.click(screen.getByRole("dialog").parentElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("problème du jour : le résultat du problème, sans jauge ni bilan de séance", () => {
    const { rerender } = render(<SessionSummaryDialog record={record} daily={{ solved: true }} onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: "Réussi !" })).toBeTruthy();
    expect(screen.queryByText(/SÉANCE TERMINÉE/)).toBeNull();
    rerender(<SessionSummaryDialog record={record} daily={{ solved: false }} onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: "Raté aujourd’hui" })).toBeTruthy();
  });

  it("ne félicite que si la séance est réussie", () => {
    expect(sessionTitle({ attempts: 2, successes: 0 })).toBe("Difficile, on y retourne !");
    expect(sessionTitle({ attempts: 3, successes: 2 })).toBe("Tu progresses !");
    expect(sessionTitle({ attempts: 3, successes: 3 })).toBe("Bravo, bien joué !");
  });
});
