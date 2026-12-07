import { describe, expect, it } from "vitest";
import { plainCoachText } from "../lib/coachText";
import { speakableText } from "../lib/speech";

describe("Texte de Galahad sans « — » ni « ; »", () => {
  it("remplace le point-virgule par un point et une majuscule", () => {
    expect(plainCoachText("Une pièce attaque deux cibles à la fois ; l’adversaire n’en sauve qu’une."))
      .toBe("Une pièce attaque deux cibles à la fois. L’adversaire n’en sauve qu’une.");
    expect(plainCoachText("It attacks two pieces at once; the opponent saves only one.")).toBe("It attacks two pieces at once. The opponent saves only one.");
  });

  it("garde un coup en minuscule et évite la ponctuation doublée", () => {
    expect(plainCoachText("Le fou menace ; e4 est faible.")).toBe("Le fou menace. e4 est faible.");
    expect(plainCoachText("Il menace la dame. ; Le roi est exposé.")).toBe("Il menace la dame. Le roi est exposé.");
  });

  it("remplace le tiret cadratin par une virgule", () => {
    expect(plainCoachText("Fourchette — une pièce attaque deux cibles.")).toBe("Fourchette, une pièce attaque deux cibles.");
    expect(plainCoachText("Rien à changer.")).toBe("Rien à changer.");
  });

  it("n'en laisse rien dans la voix", () => {
    expect(speakableText("Bien joué — la dame est libre ; le roi aussi.")).not.toMatch(/[—;]/);
  });

  it("fait dire « virgule » à la voix française", () => {
    expect(speakableText("Tu perds 0.7 pion.")).toContain("0,7");
  });

  it("ne fait pas dire les numéros de coups", () => {
    expect(speakableText("Tu perds 0.7 pion après 9.h3.")).not.toContain("9");
    // The same sentence with and without numbers has to be said the same way.
    expect(speakableText("Parade : 3…g6 (2...Be7, 6. Bxf7+ 6… Ke7).")).toBe(speakableText("Parade : g6 (Be7, Bxf7+ Ke7)."));
  });

  it("garde les chiffres qui ne numérotent pas un coup", () => {
    expect(speakableText("Tu quittes la théorie au coup 12. d4 était connu.")).toContain("12.");
    expect(speakableText("Le fou vise f7. e5 suit.")).toContain("7.");
    expect(speakableText("Il en reste 3… courage.")).toContain("3");
  });
});
