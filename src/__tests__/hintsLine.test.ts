import { describe, it, expect } from "vitest";
import { solutionExplanation, lineWalkthrough, lineWinsMaterial, lineLosesMaterial } from "../lib/hints";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("lineWalkthrough", () => {
  it("explique chaque demi-coup avec la position qui en résulte", () => {
    const steps = lineWalkthrough("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", ["a1a8", "e8e7", "a8a7"]);
    expect(steps?.map((step) => step.san)).toEqual(["Ra8+", "Ke7", "Ra7+"]);
    expect(steps?.[0].own).toBe(true);
    expect(steps?.[1].own).toBe(false);
    expect(steps?.[2].fen.split(" ")[1]).toBe("b");
  });

  it("explique une défense qui laisse une pièce en prise au lieu de « sans menace »", () => {
    const steps = lineWalkthrough("5rk1/4n3/8/8/8/B7/8/6K1 w - - 0 1", ["g1h1", "e7g6", "a3f8", "g6f8"]);
    expect(steps?.[1].san).toBe("Ng6");
    expect(steps?.[1].text).toContain("il laisse sa tour f8 en prise");
    expect(steps?.[1].text).not.toContain("sans menace immédiate");
  });

  it("renvoie null pour une ligne trop courte ou invalide", () => {
    expect(lineWalkthrough(START, ["e2e4"])).toBeNull();
    expect(lineWalkthrough(START, ["e2e4", "e2e4"])).toBeNull();
  });
});

describe("lineWalkthrough : conclusion", () => {
  it("conclut sur le gain de matériel et ne donne pas de bilan en plein échange", () => {
    const steps = lineWalkthrough("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", ["e4d5", "e8e7", "d5d6"]);
    expect(steps?.[0].text).not.toContain("Bilan");
    expect(steps?.[1].text).toContain("Depuis le début de la ligne, tu as gagné 1 point");
    expect(steps?.[2].text).toContain("Fin de la ligne : tu gagnes 1 point de matériel");
  });

  it("raccourcit une ligne qui s'arrête juste après une capture du joueur", () => {
    const steps = lineWalkthrough("4k3/8/8/3p4/8/8/8/R3K3 w - - 0 1", ["a1a5", "e8e7", "a5d5"]);
    expect(steps?.map((step) => step.san)).toEqual(["Ra5", "Ke7"]);
  });

  it("ne parle d'avantage positionnel que si le moteur le confirme", () => {
    const pv = ["a1a8", "e8e7"];
    const fen = "4k3/8/8/8/8/8/8/R3K3 w - - 0 1";
    expect(lineWalkthrough(fen, pv, 150)?.[1].text).toContain("Ça se joue sur la position");
    expect(lineWalkthrough(fen, pv, 10)?.[1].text).toContain("position équilibrée");
    expect(lineWalkthrough(fen, pv, -200)?.[1].text).toContain("meilleure défense");
    expect(lineWalkthrough(fen, pv)?.[1].text).not.toContain("avantage");
  });
});

describe("lineWalkthrough : longueur", () => {
  it("montre la ligne jusqu'au gain annoncé par solutionExplanation (au-delà de 6 demi-coups)", () => {
    const fen = "4k3/8/8/8/8/8/8/R3K3 w - - 0 1";
    const pv = ["a1a2", "e8e7", "a2a3", "e7e6", "a3a4", "e6e5", "a4a5", "e5e4"];
    expect(lineWalkthrough(fen, pv)?.length).toBe(8);
  });
});

describe("lineWinsMaterial", () => {
  it("n'est vrai que si la ligne gagne au moins 2 points de matériel", () => {
    expect(lineWinsMaterial("4k3/8/8/3q4/8/8/8/R3K3 w - - 0 1", ["a1a5", "e8e7", "a5d5"])).toBe(true);
    expect(lineWinsMaterial("4k3/8/8/3p4/8/8/8/R3K3 w - - 0 1", ["a1a5", "e8e7", "a5d5"])).toBe(false);
    // Line cut on the capture: the d8 rook recaptures on d5, the knight brings nothing.
    expect(lineWinsMaterial("3rk3/8/8/3n4/8/8/8/R3K3 w - - 0 1", ["a1a5", "e8e7", "a5d5"])).toBe(false);
    expect(lineWinsMaterial(START, ["e2e4", "e7e5", "g1f3"])).toBe(false);
  });
});

describe("lineWalkthrough après un coup refusé (opponentFirst)", () => {
  const fen = "4k3/8/1b6/8/3Q4/8/8/4K3 b - - 0 1";
  const pv = ["b6d4", "e1f1", "d4a1", "f1e2"];

  it("commence par la réponse adverse et compte la perte du joueur", () => {
    const steps = lineWalkthrough(fen, pv, -900, { opponentFirst: true });
    expect(steps?.[0].uci).toBe("b6d4");
    expect(steps?.[0].own).toBe(false);
    expect(steps?.[1].own).toBe(true);
    expect(steps?.[steps.length - 1].text).toContain("tu cèdes");
  });

  it("ne redit le bilan que s'il a changé", () => {
    const steps = lineWalkthrough("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1", ["d1d5", "e8e7", "d5a5", "e7e8", "a5a6", "e8e7", "a6a5", "e7e8"], 900)!;
    expect(steps.filter((step) => step.tally.some((line) => line.startsWith("Depuis le début")))).toHaveLength(1);
  });

  it("ne répète pas au premier pas les raisons que la bulle vient de donner", () => {
    // The captured queen was undefended: the second line is the a1 rook that the bishop then threatens.
    const rookFen = "4k3/8/1b6/8/3Q4/8/8/R3K3 b - - 0 1";
    const full = lineWalkthrough(rookFen, pv, -1400, { opponentFirst: true })!;
    const steps = lineWalkthrough(rookFen, pv, -1400, { opponentFirst: true, explained: true })!;
    expect(full[0].text).toContain("\n");
    expect(steps[0].text).toBe(full[0].text.split("\n")[0]);
    expect(steps[1].text).toBe(full[1].text);
  });

  it("garde la raison du premier pas quand la bulle n'en donnait aucune", () => {
    const steps = lineWalkthrough("4k3/8/8/8/8/8/8/R1Bb2K1 b - - 0 1", ["e8e7", "c1a3"], 0, { opponentFirst: true, explained: true });
    expect(steps?.[0].text).toContain("sans menace immédiate");
  });

  it("tient compte de la prise déjà faite par le joueur", () => {
    const steps = lineWalkthrough(fen, pv, -900, { opponentFirst: true, startBalance: 9 });
    expect(steps?.[steps.length - 1].text).not.toContain("tu cèdes 9");
  });
});

describe("lineLosesMaterial", () => {
  it("est vrai quand la réponse gagne du matériel et faux sur une ligne calme", () => {
    expect(lineLosesMaterial("4k3/8/1b6/8/3Q4/8/8/4K3 b - - 0 1", ["b6d4", "e1f1", "d4a1"])).toBe(true);
    expect(lineLosesMaterial(START, ["e7e5", "g1f3", "b8c6"])).toBe(false);
  });
});

describe("fin de ligne avec menace en suspens", () => {
  it("signale que le dernier coup du joueur menace une pièce", () => {
    // Ba3 discovers the a1 rook on the d1 bishop.
    const steps = lineWalkthrough("4k3/8/8/8/8/8/8/R1Bb2K1 b - - 0 1", ["e8e7", "c1a3"], 0, { opponentFirst: true });
    expect(steps?.[1].text).toContain("menace de gagner le fou d1");
  });
});

describe("ligne qui s'arrête sur une capture du joueur (adversaire en premier)", () => {
  it("coupe avant la prise du joueur pour ne pas annoncer un gain que la reprise annulerait", () => {
    const steps = lineWalkthrough("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", ["e4d5", "g8f6", "c2c4", "f6d5"], 0, { opponentFirst: true });
    expect(steps?.map((step) => step.uci)).toEqual(["e4d5", "g8f6", "c2c4"]);
  });
});
