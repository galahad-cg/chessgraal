import { describe, expect, it } from "vitest";
import { trapDrillItems } from "../lib/drill";
import { openingGroup, type OpeningGroup } from "../lib/openingBook";
import { plainText, searchMatches } from "../lib/plainText";
import { TRAPS } from "../lib/traps";

const none = { openings: [], traps: [] };
const GROUPS: OpeningGroup[] = ["open", "semi-open", "closed", "semi-closed"];

describe("traps by group of openings", () => {
  it("puts every trap in one group, except the fool's mate", () => {
    expect(TRAPS.filter((trap) => !openingGroup(trap.moves)).map(({ id }) => id)).toEqual(["fou"]);
  });
  it("draws a group's session from its own traps only", () => {
    for (const group of GROUPS) {
      const items = trapDrillItems(none, {}, group);
      expect(items.length).toBeGreaterThan(1);
      expect(items.every(({ trap }) => openingGroup(trap.moves) === group)).toBe(true);
    }
    expect(trapDrillItems(none, {})).toHaveLength(TRAPS.length);
  });
});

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
