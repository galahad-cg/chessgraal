import { afterEach, describe, it, expect } from "vitest";
import { setActiveLanguage } from "../i18n";
import { glossarySegments } from "../lib/glossary";

afterEach(() => setActiveLanguage("fr"));

describe("glossarySegments", () => {
  it("repère un terme d'échecs et garde le reste du texte", () => {
    expect(glossarySegments("g6 : prépare le fianchetto du fou.")).toEqual([
      "g6 : prépare le ",
      { entry: expect.objectContaining({ name: "Fianchetto" }), text: "fianchetto" },
      " du fou.",
    ]);
  });

  it("ne marque que la première occurrence de chaque terme", () => {
    const termes = glossarySegments("Une fourchette, puis une autre fourchette.").filter((segment) => typeof segment !== "string");
    expect(termes).toHaveLength(1);
  });

  it("repère « cloué » et « surchargé » en fin de mot accentué", () => {
    expect(glossarySegments("Son cavalier b5 est cloué contre son roi.")).toContainEqual({ entry: expect.objectContaining({ name: "Clouage" }), text: "cloué" });
    expect(glossarySegments("Ce fou est surchargé.")).toContainEqual({ entry: expect.objectContaining({ name: "Surcharge" }), text: "surchargé" });
  });

  it("repère les termes dans un texte anglais", () => {
    setActiveLanguage("en");
    expect(glossarySegments("Da5: moves your queen to safety from their bishop ; their knight c3 is pinned to their king.")).toContainEqual({
      entry: expect.objectContaining({ name: "Clouage", label: "Pin", definition: expect.stringContaining("cannot move") }),
      text: "pinned",
    });
    expect(glossarySegments("A fork, then another fork.").filter((segment) => typeof segment !== "string")).toHaveLength(1);
    setActiveLanguage("fr");
    expect(glossarySegments("The knight is pinned.")).toEqual(["The knight is pinned."]);
  });

  it("laisse intact un texte sans terme", () => {

    expect(glossarySegments("Cf6 : développe le cavalier.")).toEqual(["Cf6 : développe le cavalier."]);
  });
  it("marque « échecs » et « prises » seulement dans la question des échecs et des prises", () => {
    const names = (text: string) => glossarySegments(text).filter((segment) => typeof segment !== "string").map((segment) => (segment as { text: string }).text);
    expect(names("Quels sont tes échecs et tes prises ?")).toEqual(["échecs", "prises"]);
    setActiveLanguage("en");
    expect(names("What are your checks and captures?")).toEqual(["checks", "captures"]);
    expect(names("Nxf7 captures a pawn and gives check.")).toEqual([]);
  });
});
