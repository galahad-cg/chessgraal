import { describe, it, expect } from "vitest";
import { promotionPlacement } from "../lib/promotion";

describe("promotionPlacement", () => {
  it("place la colonne en haut pour une promotion blanche vue du côté des Blancs", () => {
    expect(promotionPlacement("e8", "white")).toEqual({ column: 4, row: 0, fromBottom: false });
    expect(promotionPlacement("a8", "white")).toEqual({ column: 0, row: 0, fromBottom: false });
  });

  it("place la colonne en bas pour une promotion noire vue du côté des Blancs", () => {
    expect(promotionPlacement("h1", "white")).toEqual({ column: 7, row: 7, fromBottom: true });
  });

  it("inverse colonnes et rangées quand l'échiquier est retourné", () => {
    expect(promotionPlacement("e8", "black")).toEqual({ column: 3, row: 7, fromBottom: true });
    expect(promotionPlacement("a1", "black")).toEqual({ column: 7, row: 0, fromBottom: false });
  });
});
