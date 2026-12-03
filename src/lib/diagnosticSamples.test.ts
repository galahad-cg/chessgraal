import { describe, expect, it } from "vitest";
import { openingFamily } from "./diagnosticSamples";

describe("openingFamily", () => {
  it("ramène l'en-tête Opening à sa famille (jusqu'à Defense, Game, Gambit…)", () => {
    expect(openingFamily({ Opening: "Sicilian Defense: Najdorf Variation" })).toBe("Sicilian Defense");
    expect(openingFamily({ Opening: "Italian Game: Two Knights" })).toBe("Italian Game");
  });

  it("garde les deux premiers mots, séparés par des espaces et non par la lettre « s »", () => {
    expect(openingFamily({ Opening: "Ruy   Lopez Exchange Variation" })).toBe("Ruy Lopez");
    expect(openingFamily({ Opening: "Scandinavian Variation" })).toBe("Scandinavian Variation");
  });

  it("déduit le nom de l'URL ECO Chess.com en retirant la variante numérotée", () => {
    expect(openingFamily({ ECOUrl: "https://www.chess.com/openings/Ruy-Lopez-Exchange-Variation-5.O-O" })).toBe("Ruy Lopez");
    expect(openingFamily({ ECOUrl: "https://www.chess.com/openings/Sicilian-Defense-Najdorf-Variation-6.Be3-e5" })).toBe("Sicilian Defense");
  });

  it("renvoie null sans nom exploitable", () => {
    expect(openingFamily({})).toBeNull();
    expect(openingFamily({ Opening: "?" })).toBeNull();
  });
});
