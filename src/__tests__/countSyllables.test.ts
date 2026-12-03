import { describe, expect, it } from "vitest";
import { countSyllables } from "../lib/speech";

describe("countSyllables", () => {
  it("compte les groupes de voyelles", () => {
    expect(countSyllables("cavalier")).toBe(3);
    expect(countSyllables("pion")).toBe(1);
    expect(countSyllables("capturer")).toBe(3);
  });
  it("ne compte pas le e muet final", () => {
    expect(countSyllables("prise")).toBe(1);
    expect(countSyllables("variante")).toBe(2);
    expect(countSyllables("frappent")).toBe(1);
  });
  it("donne au moins une syllabe, y compris pour les chiffres et les mots vides", () => {
    expect(countSyllables("")).toBe(1);
    expect(countSyllables("...")).toBe(1);
    expect(countSyllables("4")).toBeGreaterThanOrEqual(1);
  });
});
