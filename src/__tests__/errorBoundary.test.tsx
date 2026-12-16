import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorBoundary from "../components/ErrorBoundary";

function Boom(): never {
  throw new Error("Square width not found");
}

describe("ErrorBoundary", () => {
  afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("affiche le détail de l'erreur au lieu d'un écran vide", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole("alert").textContent).toContain("Square width not found");
    expect(screen.getByRole("button", { name: "Recharger" })).toBeTruthy();
  });

  it("en production, ne montre d'abord que Recharger", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("DEV", false);
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole("alert").textContent).not.toContain("Square width not found");
    expect(screen.queryByRole("button", { name: "Copier le détail de l’erreur" })).toBeNull();
  });

  it("si l'erreur revient après un rechargement, propose de copier le détail sans l'afficher", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("DEV", false);
    const writeText = vi.fn(async (_text: string) => undefined);
    vi.stubGlobal("navigator", { userAgent: "test", clipboard: { writeText } });
    sessionStorage.setItem("chessgraal-error-reloaded-v1", "1");
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    fireEvent.click(screen.getByRole("button", { name: "Copier le détail de l’erreur" }));
    await screen.findByRole("button", { name: "Détail copié" });
    expect(writeText.mock.calls[0][0]).toContain("Square width not found");
    expect(screen.getByRole("alert").textContent).not.toContain("Square width not found");
  });

  it("laisse passer les enfants sans erreur", () => {
    render(<ErrorBoundary><p>ok</p></ErrorBoundary>);
    expect(screen.getByText("ok")).toBeTruthy();
  });
});
