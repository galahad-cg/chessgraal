import { describe, expect, it } from "vitest";
import { plainText, searchMatches } from "../lib/plainText";

describe("plainText", () => {
  it("ignores case, accents, curly apostrophes and the hyphen between words", () => {
    expect(plainText("Piège de l’Éléphant")).toBe("piege de l'elephant");
    expect(plainText("Caro-Kann")).toBe("caro kann");
    expect(plainText("Semi\u2060-\u2060ouvertes")).toBe("semi ouvertes");
  });
  it("keeps a score as it is", () => expect(plainText("1-0")).toBe("1-0"));
});

describe("searchMatches", () => {
  it("finds a name without its small words, in any order", () => {
    expect(searchMatches("Gambit roi accepté", "gambit du roi")).toBe(true);
    expect(searchMatches("Piège de l’éléphant", "éléphant piege")).toBe(true);
    expect(searchMatches("Mat du berger", "mat du fou")).toBe(false);
  });
  it("does not take a small word alone for a match", () => expect(searchMatches("Mat du fou", "les")).toBe(false));
});
