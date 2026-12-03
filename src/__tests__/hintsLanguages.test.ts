import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import { openingCostLine } from "../lib/diagnosticOpenings";
import { openingName, theoryExitNote } from "../lib/openings";
import { bestMoveTheme, missedThemeText, solutionExplanation, threatHint } from "../lib/hints";

afterEach(() => setActiveLanguage("fr"));

/** A French word that must never linger in an English text. */
const FRENCH = /\b(tu|ton|ta|tes|pièce|menace|cavalier|fourchette|clouage|mat en)\b/i;

const FORK = "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1";

describe("Galahad en anglais", () => {
  it("explique la solution", () => {
    setActiveLanguage("en");
    expect(solutionExplanation("n3k3/2p5/B7/P7/8/8/8/4K3 w - - 0 1", "a6b7")).toContain("possible trapped piece");
    expect(solutionExplanation("6k1/5ppp/8/N7/8/8/8/R5K1 w - - 0 1", "a5b3")).toContain("back-rank mate threat");
    expect(solutionExplanation("3k4/8/8/8/8/3q4/8/3QK3 b - - 0 1", "d3d1")).toContain("to trade queens");
  });

  it("garde le français intact après un passage en anglais", () => {
    setActiveLanguage("en");
    const english = solutionExplanation("3k4/8/8/8/8/3q4/8/3QK3 b - - 0 1", "d3d1");
    setActiveLanguage("fr");
    const french = solutionExplanation("3k4/8/8/8/8/3q4/8/3QK3 b - - 0 1", "d3d1");
    expect(english).not.toEqual(french);
    expect(french).toContain("pour échanger les dames");
  });

  it("donne un indice de menace sans mot français", () => {
    setActiveLanguage("en");
    const hint = threatHint("4k3/8/8/8/8/8/4q3/4K3 w - - 0 1") ?? "";
    expect(hint).toMatch(/king/i);
    expect(hint).not.toMatch(FRENCH);
  });

  it("nomme le thème d'une fourchette dans les deux langues", () => {
    setActiveLanguage("en");
    expect(bestMoveTheme(FORK, "d5c7")).toBe("a fork");
    expect(missedThemeText(FORK, "d5c7")).toMatch(/^You are missing a fork on /);
    setActiveLanguage("fr");
    expect(bestMoveTheme(FORK, "d5c7")).toBe("une fourchette");
    expect(missedThemeText(FORK, "d5c7")).toMatch(/^Tu rates une fourchette sur /);
  });
});

describe("Ouvertures en anglais", () => {
  it("nomme l'ouverture en anglais britannique, quelle que soit la forme stockée", () => {
    setActiveLanguage("en");
    expect(openingName("Sicilian Defense")).toBe("Sicilian Defence");
    expect(openingName("Partie italienne")).toBe("Italian Game");
    expect(openingName("Italian Game: Giuoco Piano")).toBe("Italian Game: Giuoco Piano");
    expect(openingName("Nom inconnu")).toBe("Nom inconnu");
    setActiveLanguage("fr");
    expect(openingName("Sicilian Defense")).toBe("Défense sicilienne");
  });

  it("dit le coût et la sortie de théorie en anglais", () => {
    setActiveLanguage("en");
    const stat = { opening: "Défense Philidor", color: "b" as const, games: 3, wins: 1, draws: 0, losses: 2, scorePct: 33, openingErrorsPerGame: 1, openingLossPawns: 0.6, toWork: true, keys: [] };
    expect(openingCostLine(stat as never)).toBe("Your Philidor Defence costs you 0.6 pawns on average");
    expect(theoryExitNote({ eco: "C41", name: "Philidor Defense", lastTheoryPly: 4, continuations: ["Nf6", "Be7"] }, true)).toBe(
      "You leave known theory (Philidor Defence). Known variations continue with Nf6 or Be7.",
    );
  });
});
