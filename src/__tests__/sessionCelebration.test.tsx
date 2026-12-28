import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import WeekCup from "../components/training/WeekCup";
import SessionCelebration, { CupCelebration } from "../components/training/SessionCelebration";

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

  it("drops sweets into the plastic cup only, confetti over the others", () => {
    const plastic = render(<CupCelebration cup="plastic" />).container;
    expect(plastic.querySelectorAll(".cup-candy").length).toBeGreaterThan(0);
    expect(plastic.querySelector(".session-confetti")).toBeNull();
    const wood = render(<CupCelebration cup="wood" />).container;
    expect(wood.querySelector(".cup-candy")).toBeNull();
    expect(wood.querySelector(".session-confetti")).toBeTruthy();
  });
  it("keeps the sweets of the week in the cup, in the same colours", () => {
    const colors = (node: Element) => [...node.querySelectorAll("[data-candy]")].map((sweet) => sweet.getAttribute("data-candy"));
    const won = colors(render(<CupCelebration cup="plastic" />).container);
    expect(colors(render(<WeekCup cup="plastic" won engraved />).container)).toEqual(won);
    expect(colors(render(<WeekCup cup="plastic" won />).container)).toEqual([]);
  });
});
