import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import { pick, pickAs, resetPicks } from "../lib/hints/core";

const lines = ["a", "b", "c", "d"];

beforeEach(resetPicks);
afterEach(() => setActiveLanguage("fr"));

describe("pick : tournures avec mémoire", () => {
  it("garde la même phrase pour une même position", () => {
    const first = pick("x", lines, "pos1");
    for (let i = 0; i < 5; i += 1) expect(pick("x", lines, "pos1")).toBe(first);
  });

  it("ne redit pas une tournure avant d'avoir épuisé les autres", () => {
    const said = Array.from({ length: 4 }, (_, i) => pickAs("y", ...lines.map((l) => l + i)).slice(0, 1));
    expect(new Set(said).size).toBe(4);
  });

  it("ne répète jamais deux fois de suite la même tournure, quelle que soit la position", () => {
    let previous = "";
    for (let i = 0; i < 200; i += 1) {
      const line = pick("z", lines, `seed${i}`);
      expect(line).not.toBe(previous);
      previous = line;
    }
  });

  it("sépare les langues et les intentions", () => {
    const fr = pick("w", lines, "s");
    setActiveLanguage("en");
    expect(lines).toContain(pick("w", lines, "s"));
    setActiveLanguage("fr");
    expect(pick("w", lines, "s")).toBe(fr);
  });

  it("renvoie l'unique variante telle quelle", () => {
    expect(pick("v", ["seule"])).toBe("seule");
  });
});
