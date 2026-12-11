import { describe, expect, it } from "vitest";
import { positionsBeforeLeaving } from "../components/usePositionHistory";

describe("quitter une variante en jouant un autre coup", () => {
  const lineFens = ["f1", "f2", "f3", "f4"];
  it("garde les coups suivis dans la variante, jusqu'à la position affichée", () => {
    expect(positionsBeforeLeaving("root", lineFens, 3)).toEqual(["root", "f1", "f2", "f3"]);
  });
  it("à la racine de la variante, seule la position de départ est gardée", () => {
    expect(positionsBeforeLeaving("root", lineFens, 0)).toEqual(["root"]);
  });
  it("sans variante ouverte, seule la position de départ est gardée", () => {
    expect(positionsBeforeLeaving("root", null, 2)).toEqual(["root"]);
  });
  it("un demi-coup affiché au-delà de la variante reste borné", () => {
    expect(positionsBeforeLeaving("root", ["f1"], 5)).toEqual(["root", "f1"]);
  });
});
