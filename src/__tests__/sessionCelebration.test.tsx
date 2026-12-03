import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import SessionCelebration from "../components/training/SessionCelebration";

afterEach(cleanup);

describe("célébration de fin de séance", () => {
  it("affiche la réussite en pourcentage et les confettis quand au moins une réponse est acceptée", () => {
    const { container } = render(<SessionCelebration attempts={4} successes={3} />);
    expect(screen.getByRole("img", { name: "Réussite : 75 %" })).toBeTruthy();
    expect(container.querySelectorAll(".session-confetti span").length).toBeGreaterThan(0);
  });

  it("pas de confettis quand rien n'est réussi", () => {
    const { container } = render(<SessionCelebration attempts={3} successes={0} />);
    expect(screen.getByRole("img", { name: "Réussite : 0 %" })).toBeTruthy();
    expect(container.querySelector(".session-confetti")).toBeNull();
  });

  it("ne divise pas par zéro sans tentative", () => {
    render(<SessionCelebration attempts={0} successes={0} />);
    expect(screen.getByRole("img", { name: "Réussite : 0 %" })).toBeTruthy();
  });
});
