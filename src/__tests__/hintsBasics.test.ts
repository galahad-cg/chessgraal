import { describe, it, expect } from "vitest";
import { solutionThemes, motifHint, parseUci, threatHint, variationHint, bestMoveTheme, missedThemeText, pieceHint, passedPawns, exposedKing, openFileAgainstKing } from "../lib/hints";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("parseUci", () => {
  it("découpe un coup UCI, promotion comprise", () => {
    expect(parseUci("e2e4")).toEqual({ from: "e2", to: "e4", promotion: undefined });
    expect(parseUci("a7a8q")).toEqual({ from: "a7", to: "a8", promotion: "q" });
  });

  it("refuse une écriture invalide", () => {
    expect(parseUci("e2")).toBeNull();
    expect(parseUci("z9z9")).toBeNull();
    expect(parseUci("")).toBeNull();
  });
});

describe("threatHint", () => {
  it("signale une pièce attaquée par une pièce de moindre valeur", () => {
    // The black knight on c3 attacks the white queen on d1 (protected by the king, but far more valuable).
    expect(threatHint("4k3/8/8/8/8/2n5/8/3QK3 w - - 0 1")).toContain("dame d1");
  });

  it("signale une pièce sans défenseur", () => {
    // The black rook on d8 attacks the white rook on d1, which is undefended (the white king is on g1).
    expect(threatHint("3rk3/8/8/8/8/8/8/3R2K1 w - - 0 1")).toContain("tour d1");
  });

  it("indique un échec à parer", () => {
    expect(threatHint("4k3/8/8/8/8/8/4r3/4K3 w - - 0 1")).toMatch(/échec/i);
  });

  it("ne signale rien quand aucune pièce n'est menacée", () => {
    expect(threatHint(START)).toBe("Rien d’immédiat ne te menace. Ni échec ni prise pour toi : cherche une menace à créer.");
  });
});

describe("motifHint", () => {
  it("reconnaît une capture", () => {
    expect(motifHint("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e4d5")).toMatch(/prise|prendre/);
  });

  it("reconnaît un échec", () => {
    expect(motifHint("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", "a1a8")).toMatch(/échec/i);
  });

  it("reconnaît un mat", () => {
    expect(motifHint("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "a1a8")).toMatch(/mat|finir|arrêter/);
  });

  it("reconnaît un coup tranquille", () => {
    expect(motifHint("4k3/8/8/8/8/8/8/4K2R w - - 0 1", "h1h2")).toMatch(/Pas de prise ni d’échec|coup calme/);
  });

  it("reconnaît une promotion et un roque", () => {
    expect(motifHint("8/P7/8/8/8/2k5/8/7K w - - 0 1", "a7a8q")).toContain("promotion");
    expect(motifHint("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "e1g1")).toContain("roque");
  });

  it("renvoie null pour un coup illégal ou mal écrit", () => {
    expect(motifHint(START, "e2e5")).toBeNull();
    expect(motifHint(START, "nimporte")).toBeNull();
  });
});

describe("variationHint", () => {
  it("écrit la variante avec les numéros de coups", () => {
    expect(variationHint(START, ["e2e4", "e7e5", "g1f3"])).toBe("1. e4 e5 2. Nf3");
  });

  it("limite le nombre de demi-coups", () => {
    expect(variationHint(START, ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5"], 2)).toBe("1. e4 e5");
  });

  it("commence par un numéro suivi de points de suspension quand les Noirs jouent", () => {
    const afterE4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    expect(variationHint(afterE4, ["e7e5", "g1f3"])).toBe("1… e5 2. Nf3");
  });

  it("s'arrête au premier coup illégal et renvoie null s'il n'y en a aucun de valide", () => {
    expect(variationHint(START, ["e2e4", "e2e4"])).toBe("1. e4");
    expect(variationHint(START, ["e2e5"])).toBeNull();
    expect(variationHint(START, [])).toBeNull();
  });
});

describe("missedThemeText", () => {
  it("dit ce que le motif visait, sans le coup ni la pièce qui le joue", () => {
    expect(missedThemeText("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "d5c7")).toBe("Tu rates une fourchette sur son roi et sa tour a8.");
    expect(missedThemeText("4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1", "f1b5")).toBe("Tu rates un clouage de son cavalier c6.");
    expect(missedThemeText("4k2r/8/8/8/8/8/8/R3K3 w - - 0 1", "a1a8")).toBe("Tu rates une enfilade sur son roi et sa tour h8.");
  });

  it("ne parle pas d'un pion cloué que la dame ne gagne pas, mais garde celui qu'elle gagne", () => {
    // Qd5 defends the rook and hits a8; f7 is pinned to the king but twice defended and guarding nothing.
    expect(missedThemeText("r4rk1/pQ3p2/3P3p/1N4p1/6q1/1P6/P5P1/3R2K1 w - - 0 1", "b7d5") ?? "").not.toContain("clouage");
    // Here the pinned f7 pawn falls: the queen and the rook attack it, only the king defends it.
    expect(missedThemeText("6k1/5p2/8/8/8/8/8/3Q1RK1 w - - 0 1", "d1d5")).toBe("Tu rates un clouage de son pion f7.");
  });

  it("se tait quand le coup n'a pas de thème", () => {
    expect(missedThemeText("4k3/8/8/8/8/8/P7/4K3 w - - 0 1", "a2a3")).toBeNull();
  });
});

describe("bestMoveTheme", () => {
  it("reconnaît une fourchette de cavalier", () => {
    expect(bestMoveTheme("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "d5c7")).toBe("une fourchette");
  });

  it("nomme le type de pièce menacée, sans la case", () => {
    const theme = bestMoveTheme("r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3", "c6a5");
    expect(theme).toBe("une menace sur un fou adverse");
  });

  it("ne dit rien d'un coup tranquille", () => {
    expect(bestMoveTheme("4k3/8/8/8/8/8/P7/4K3 w - - 0 1", "a2a3")).toBeNull();
  });

  it("est ajouté à l'indice du motif", () => {
    expect(motifHint("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "d5c7")).toContain("Thème à chercher : une fourchette");
  });
});

describe("indices 1 et 3 plus guidants", () => {
  it("threatHint signale une pièce adverse vulnérable sans la nommer", () => {
    const text = threatHint("4k3/8/8/8/3r4/8/8/3RK3 w - - 0 1");
    expect(text).not.toMatch(/d4/);
    expect(text).toMatch(/mal gardée|pièce faible|garde mal/);
    expect(text).toBe("Rien d’immédiat ne te menace, mais une pièce adverse est mal gardée. Fais ta tournée : une prise. Gagne-t-elle quelque chose ?");
  });

  it("threatHint compte les échecs et les prises sans les nommer", () => {
    expect(threatHint("4k3/8/8/8/8/8/8/R3K3 w - - 0 1")).toBe("Rien d’immédiat ne te menace. Fais ta tournée : un échec. Commence par les échecs.");
  });

  it("pieceHint donne la direction de la pièce", () => {
    expect(pieceHint("4k3/8/8/8/8/8/P7/4K3 w - - 0 1", "a2a3")).toContain("peut avancer");
    expect(pieceHint("4k3/8/8/8/8/8/R7/4K3 w - - 0 1", "a2a1")).toContain("peut reculer");
  });
});

describe("passedPawns", () => {
  it("repère un pion passé et ignore un pion bloqué par un pion voisin", () => {
    expect(passedPawns("4k3/p7/8/8/4P3/8/8/4K3 w - - 0 1", "w")).toEqual(["e4"]);
    expect(passedPawns("4k3/4p3/8/8/4P3/8/8/4K3 w - - 0 1", "w")).toEqual([]);
    expect(passedPawns("4k3/3p4/8/8/4P3/8/8/4K3 w - - 0 1", "w")).toEqual([]);
  });
});

describe("exposedKing", () => {
  it("signale un roi sans pion devant lui seulement si l'adversaire a dame ou tour", () => {
    expect(exposedKing("6k1/8/8/8/8/8/8/R3K3 w - - 0 1", "b")).toBe("g8");
    expect(exposedKing("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "b")).toBeNull();
    expect(exposedKing("6k1/8/8/8/8/8/8/4K3 w - - 0 1", "b")).toBeNull();
  });
});

describe("openFileAgainstKing", () => {
  it("signale la colonne du roi adverse sans pion si on a tour ou dame", () => {
    expect(openFileAgainstKing("6k1/5p1p/8/8/8/8/8/R3K3 w - - 0 1", "w")).toBe("g");
    expect(openFileAgainstKing("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "w")).toBeNull();
    expect(openFileAgainstKing("6k1/5p1p/8/8/8/8/8/4K3 w - - 0 1", "w")).toBeNull();
  });
});

describe("fourchette", () => {
  it("attaque deux pièces : un pion ne compte pas", () => {
    expect(solutionThemes("7k/8/8/3r4/p3r3/8/8/1N4K1 w - - 0 1", "b1c3")).toContain("fork");
    expect(solutionThemes("7k/8/8/8/p3r3/8/8/1N4K1 w - - 0 1", "b1c3")).not.toContain("fork");
  });
});
