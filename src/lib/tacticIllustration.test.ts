import { describe, expect, it } from "vitest";
import { forkIllustration, lineIllustration, tacticIllustration } from "./tacticIllustration";
import { forkSentence, withoutMove } from "../components/PositionCoach";

// The knight g4 jumps to f6: check to the king e8 and attack on the queen d7.
const KNIGHT_FORK = { fen: "4k3/3q4/8/8/6N1/8/8/4K3 w - - 0 1", uci: "g4f6" };

describe("forkIllustration", () => {
  it("dessine les deux cibles d'une fourchette de cavalier", () => {
    const fork = forkIllustration("Le cavalier fait une fourchette : il attaque son roi et sa dame d7.", [KNIGHT_FORK]);
    expect(fork).toMatchObject({ from: "f6", uci: "g4f6", san: "Nf6+", captured: false });
    expect(fork?.fen).toBe("4k3/3q4/5N2/8/8/8/8/4K3 b - - 1 1");
    expect(fork?.arrows.sort()).toEqual(["f6d7", "f6e8"]);
  });

  it("reconnaît aussi l'ancienne tournure « fourchette du cavalier »", () => {
    expect(forkIllustration("Pour capturer un pion : fourchette du cavalier, qui attaque son roi et sa dame d7.", [KNIGHT_FORK])).not.toBeNull();
  });

  it("ne dessine rien si la pièce nommée n'est pas celle qui fourche", () => {
    expect(forkIllustration("La dame fait une fourchette : elle attaque son roi et sa dame d7.", [KNIGHT_FORK])).toBeNull();
  });

  it("ne dessine rien si une case citée n'est pas une cible", () => {
    expect(forkIllustration("Le cavalier fait une fourchette : il attaque son roi et sa dame a7.", [KNIGHT_FORK])).toBeNull();
  });

  it("ne dessine rien sans fourchette dans la ligne", () => {
    expect(forkIllustration("Ce coup développe le cavalier.", [KNIGHT_FORK])).toBeNull();
  });
});

// The bishop f1 goes to b5: it pins the knight c6 against the king e8.
const PIN = { fen: "4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1", uci: "f1b5" };
// The bishop f1 goes to b5 (protected by the pawn a4): the queen d7 must move aside and leaves the rook e8.
const SKEWER = { fen: "4rk2/3q4/8/8/P7/8/8/5BK1 w - - 0 1", uci: "f1b5" };

describe("lineIllustration", () => {
  it("dessine la ligne du clouage : cloueur vers pièce clouée, puis pièce clouée vers le roi", () => {
    const pin = lineIllustration("Le cavalier c6 est cloué contre son roi.", [PIN]);
    expect(pin).toMatchObject({ uci: "f1b5", san: "Bb5", from: "b5", arrows: ["b5c6", "c6e8"] });
    expect(pin?.fen).toBe("4k3/8/2n5/1B6/8/8/8/4K3 b - - 1 1");
  });

  it("dessine l'enfilade : cloueur vers la pièce de devant, puis vers celle de derrière", () => {
    expect(lineIllustration("La dame d7 doit prendre ou s’écarter et laisser la tour e8 attaquée.", [SKEWER])?.arrows).toEqual(["b5d7", "d7e8"]);
  });

  it("répond aux termes Clouage et Enfilade par tacticIllustration, pas aux autres", () => {
    expect(tacticIllustration("Clouage", "Le cavalier c6 est cloué contre son roi.", [PIN])).not.toBeNull();
    expect(tacticIllustration("Enfilade", "La dame d7 doit prendre ou s’écarter et laisser la tour e8 attaquée.", [SKEWER])).not.toBeNull();
    expect(tacticIllustration("Théorie", "Le cavalier c6 est cloué contre son roi.", [PIN])).toBeNull();
  });

  it("ne dessine rien si la pièce nommée n'est pas clouée par ce coup", () => {
    expect(lineIllustration("Le cavalier a6 est cloué contre son roi.", [PIN])).toBeNull();
    expect(lineIllustration("Ce coup développe le fou.", [PIN])).toBeNull();
  });
});

describe("discoveryIllustration", () => {
  const ATTACK = { fen: "4q1k1/5ppp/8/8/4B3/8/5PPP/4RK2 w - - 0 1", uci: "e4c6" };
  const CHECK = { fen: "4k3/8/8/8/4B3/8/8/4RK2 w - - 0 1", uci: "e4d5" };

  it("dessine le coup de la pièce qui s'écarte, puis la ligne démasquée vers la pièce visée", () => {
    expect(tacticIllustration("Attaque à la découverte", "Il attaque à la découverte possible.", [ATTACK])).toMatchObject({ uci: "e4c6", arrows: ["e4c6", "e1e8"], from: "e1" });
  });

  it("dessine la ligne vers le roi pour un échec à la découverte", () => {
    expect(tacticIllustration("Attaque à la découverte", "Un échec à la découverte.", [CHECK])).toMatchObject({ arrows: ["e4d5", "e1e8"] });
  });

  it("ne dessine rien si le coup ne démasque aucune ligne", () => {
    expect(tacticIllustration("Attaque à la découverte", "Il attaque à la découverte possible.", [{ fen: ATTACK.fen, uci: "e1e2" }])).toBeNull();
  });
});

describe("forkSentence", () => {
  it("fait deux phrases de « : fourchette du cavalier, qui attaque… »", () => {
    expect(forkSentence("Pour capturer un pion : fourchette du cavalier, qui attaque son roi et sa dame d7."))
      .toBe("Pour capturer un pion. Le cavalier fait une fourchette : il attaque son roi et sa dame d7.");
  });

  it("accorde l'article et le pronom pour la dame", () => {
    expect(forkSentence("Pour gagner du matériel ; fourchette de la dame, qui attaque la tour a1 et le fou h8."))
      .toBe("Pour gagner du matériel. La dame fait une fourchette : elle attaque la tour a1 et le fou h8.");
  });

  it("une fois le coup retiré de la bulle, la phrase de fourchette ne commence pas par un point", () => {
    expect(withoutMove(forkSentence("Nxb2 : fourchette du cavalier, qui attaque ta tour b2 et ta dame b6.")))
      .toBe("Le cavalier fait une fourchette : il attaque ta tour b2 et ta dame b6.");
  });

  it("dans « Ta meilleure réponse », la virgule du libellé introduit aussi la phrase de fourchette", () => {
    expect(forkSentence("Cxf6+ pour capturer un pion, fourchette du cavalier, qui attaque son roi et sa dame d7 ; 2 coups plus tard", true))
      .toBe("Cxf6+ pour capturer un pion. Le cavalier fait une fourchette : il attaque son roi et sa dame d7 ; 2 coups plus tard");
  });

  it("laisse le reste du texte intact", () => {
    expect(forkSentence("Dg5, fourchette de la dame…")).toBe("Dg5, fourchette de la dame…");
    expect(forkSentence(null)).toBeNull();
  });
});
