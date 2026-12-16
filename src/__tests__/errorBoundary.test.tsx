import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorBoundary from "../components/ErrorBoundary";

function Boom(): never {
  throw new Error("Square width not found");
}

describe("ErrorBoundary", () => {
  afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllEnvs(); });

  it("affiche le détail de l'erreur au lieu d'un écran vide", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole("alert").textContent).toContain("Square width not found");
    expect(screen.getByRole("button", { name: "Recharger" })).toBeTruthy();
  });

  it("en production, ne montre que Recharger, sans le détail", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("DEV", false);
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole("alert").textContent).not.toContain("Square width not found");
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Recharger"]);
  });

  it("si l'erreur revient après un rechargement, invite à relancer l'application", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("DEV", false);
    sessionStorage.setItem("chessgraal-error-reloaded-v1", "1");
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole("alert").textContent).toContain("relance");
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("laisse passer les enfants sans erreur", () => {
    render(<ErrorBoundary><p>ok</p></ErrorBoundary>);
    expect(screen.getByText("ok")).toBeTruthy();
  });
});
