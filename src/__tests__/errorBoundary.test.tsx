import { render, screen } from "@testing-library/react";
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
    expect(screen.getByRole("button", { name: "Copier" })).toBeTruthy();
  });

  it("laisse passer les enfants sans erreur", () => {
    render(<ErrorBoundary><p>ok</p></ErrorBoundary>);
    expect(screen.getByText("ok")).toBeTruthy();
  });
});
