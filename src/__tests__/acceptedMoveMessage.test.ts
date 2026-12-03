import { describe, expect, it } from "vitest";
import type { compareCandidate } from "../lib/exerciseCompare";
import { acceptedMoveMessage } from "../components/training/exerciseMessages";

const comparison = (isBest: boolean) => ({ isBest, keepsForcedMate: false, acceptable: true }) as ReturnType<typeof compareCandidate>;

describe("acceptedMoveMessage", () => {
  it("nomme le meilleur coup quand le coup joué n'est qu'acceptable", () => {
    expect(acceptedMoveMessage("Fb3", comparison(false), "Fb3.", "Cd5")).toMatch(/^Coup acceptable : Fb3.* Le meilleur coup était Cd5 \(flèche\)\.$/);
  });

  it("ne dit rien de plus quand le meilleur coup a été trouvé ou que le coup est le même", () => {
    expect(acceptedMoveMessage("Cd5", comparison(true), "Cd5.", "Cd5")).toBe("Cd5 est le meilleur coup.");
    expect(acceptedMoveMessage("Fb3", comparison(false), "Fb3.", "Fb3")).not.toMatch(/meilleur coup était/);
  });
});
