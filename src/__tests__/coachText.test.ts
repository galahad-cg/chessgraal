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

  it("fait dire « virgule » à la voix française, sans toucher aux numéros de coups", () => {
    const spoken = speakableText("Tu perds 0.7 pion après 9.h3.");
    expect(spoken).toContain("0,7");
    expect(spoken).not.toContain("9,");
  });
});
