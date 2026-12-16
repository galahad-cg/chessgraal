import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ErrorBoundary from "../components/ErrorBoundary";

function Boom(): never {
  throw new Error("Square width not found");
}

describe("ErrorBoundary", () => {
  it("affiche le détail de l'erreur au lieu d'un écran vide", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole("alert").textContent).toContain("Square width not found");
    expect(screen.getByRole("button", { name: "Copier le détail" })).toBeTruthy();
  });

  it("en production, garde le détail hors de l'écran et le met dans le presse-papiers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("DEV", false);
    const writeText = vi.fn(async (_text: string) => undefined);
    vi.stubGlobal("navigator", { userAgent: "test", clipboard: { writeText } });
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole("alert").textContent).not.toContain("Square width not found");
    fireEvent.click(screen.getByRole("button", { name: "Copier le détail" }));
    await screen.findByRole("button", { name: "Détail copié" });
    expect(writeText.mock.calls[0][0]).toContain("Square width not found");
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("laisse passer les enfants sans erreur", () => {
    render(<ErrorBoundary><p>ok</p></ErrorBoundary>);
    expect(screen.getByText("ok")).toBeTruthy();
  });
});
