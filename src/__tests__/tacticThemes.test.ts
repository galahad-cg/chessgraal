import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { solutionExplanation, solutionThemes } from "../lib/hints";
import { countPlayedTactics, exerciseThemes, exposedKing, motifNote, parriedThreat, motifStats, punishNote, punishThemes, recurringMotifNote } from "../lib/tacticThemes";
import type { ReviewMove } from "../lib/types";

describe("solutionThemes", () => {
  it("reconnaît le mat du couloir", () => {
    expect(solutionThemes("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a8")).toEqual(expect.arrayContaining(["mate", "back-rank"]));
  });

  it("reconnaît la fourchette", () => {
    expect(solutionThemes("4k3/8/3q1r2/8/8/2N5/8/4K3 w - - 0 1", "c3e4")).toContain("fork");
  });

  it("reconnaît le clouage", () => {
    expect(solutionThemes("4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1", "f1b5")).toContain("pin");
  });

  it("reconnaît le clouage exploité : une pièce déjà clouée au roi est attaquée et ne peut pas fuir", () => {
    // The bishop b5 already pins the knight c6 to the king e8: the pawn d5 attacks it.
    expect(solutionThemes("4k3/8/2n5/1B6/3P4/8/8/4K3 w - - 0 1", "d4d5")).toContain("pin");
    // Without the bishop's pin, the same pawn push is not a pin.
    expect(solutionThemes("4k3/8/2n5/8/3P4/8/8/4KB2 w - - 0 1", "d4d5")).not.toContain("pin");
  });

  it("voit la promotion que la ligne du moteur finit par obtenir, même après des coups calmes", () => {
    const fen = "8/8/P7/8/8/8/8/k1K5 w - - 0 1";
    expect(solutionThemes(fen, "a6a7", ["a6a7", "a1a2", "a7a8q"])).toContain("promotion");
    expect(solutionThemes(fen, "a6a7", ["a6a7"])).not.toContain("promotion");
  });

  it("reconnaît la pièce mal défendue", () => {
    expect(solutionThemes("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", "d1d5")).toContain("hanging");
  });

  it("suit la combinaison : sacrifice qui attire le roi, puis fourchette", () => {
    const themes = solutionThemes("6k1/5pp1/3q4/6N1/8/8/8/K6R w - - 0 1", "h1h8", ["h1h8", "g8h8", "g5f7", "h8g8", "f7d6"]);
    expect(themes).toContain("attraction");
    expect(themes).toContain("fork");
  });

  it("reconnaît le mat étouffé, qui reste un mat", () => {
    const themes = solutionThemes("6rk/6pp/8/6N1/8/8/8/K7 w - - 0 1", "g5f7");
    expect(themes).toContain("smothered");
    expect(themes).toContain("mate");
  });

  it("s'arrête quand la ligne cesse de forcer", () => {
    // The first move gives neither a check nor a capture: the fork that follows is not its own.
    expect(solutionThemes("4k3/8/3q1r2/8/8/8/8/1N2K3 w - - 0 1", "b1c3", ["b1c3", "e8d8", "c3e4"])).not.toContain("fork");
  });

  it("ne voit rien dans un coup de développement", () => {
    expect(solutionThemes("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e2e4")).toEqual([]);
  });
});

describe("exerciseThemes", () => {
  it("ajoute le mat annoncé par le moteur, dans l'ordre d'affichage", () => {
    const move = { fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", bestUci: "d1d5", pv: ["d1d5"], evalBeforeMate: 4, tacticalMotifs: [] } as unknown as ReviewMove;
    expect(exerciseThemes(move)).toEqual(["mate", "hanging"]);
  });
});

describe("bulle de la solution", () => {
  it("nomme le mat étouffé", () => {
    expect(solutionExplanation("6rk/6pp/8/6N1/8/8/8/K7 w - - 0 1", "g5f7")).toBe("Nf7 : mat étouffé, le roi est muré par ses propres pièces.");
  });

  it("explique le sacrifice d'attraction et le coup qui frappe ensuite", () => {
    const text = solutionExplanation("6k1/5pp1/3q4/6N1/8/8/8/K6R w - - 0 1", "h1h8", ["h1h8", "g8h8", "g5f7", "h8g8", "f7d6"]);
    expect(text).toMatch(/^Rh8\+ .*sacrifice qui attire le roi adverse en h8, où Nxf7\+ le frappe ensuite/);
  });
});

describe("coup intermédiaire", () => {
  const fen = "6k1/5pp1/7p/3n4/2B5/8/8/R3K3 w - - 0 1";
  const line = ["a1a8", "g8h7", "c4d5"];

  it("voit l'échec glissé avant une reprise attendue, pas avant une simple prise", () => {
    expect(solutionThemes(fen, "a1a8", line, "d5")).toContain("intermezzo");
    expect(solutionThemes(fen, "a1a8", line)).not.toContain("intermezzo");
  });

  it("l'explique dans la bulle", () => {
    expect(solutionExplanation(fen, "a1a8", line, false, "d5")).toContain("coup intermédiaire : l’échec d’abord, le cavalier en d5 se prendra ensuite");
  });

  it("ne le voit pas si la prise n'était pas possible avant l'échec", () => {
    expect(solutionThemes("6k1/5pp1/7p/3n4/8/2B5/8/R3K3 w - - 0 1", "a1a8", ["a1a8", "g8h7", "c3a5"])).not.toContain("intermezzo");
  });
});

describe("parer la menace", () => {
  const after = (fen: string, uci: string) => {
    const chess = new Chess(fen);
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
    return chess.fen();
  };

  it("range la faute qui laisse prendre une pièce déjà menacée", () => {
    const fenBefore = "3rk3/8/8/8/3N4/8/P7/4K3 w - - 0 1";
    expect(parriedThreat({ fenBefore, fenAfter: after(fenBefore, "a2a3"), uci: "a2a3", bestUci: "d4f3", refutationUci: "d8d4", cpLoss: 300 })).toBe(true);
  });

  it("laisse de côté la pièce jouée sur une case attaquée sans menace avant", () => {
    const fenBefore = "3rk3/8/8/8/8/8/P7/1N2K3 w - - 0 1";
    expect(parriedThreat({ fenBefore, fenAfter: after(fenBefore, "b1d2"), uci: "b1d2", bestUci: "b1c3", refutationUci: "d8d2", cpLoss: 300 })).toBe(false);
  });
});

describe("roi exposé", () => {
  const after = (fen: string, uci: string) => {
    const chess = new Chess(fen);
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
    return chess.fen();
  };

  it("range la faute qui ouvre le roi à la dame adverse", () => {
    // …g6 weakens the castled position: Qxg6 comes at the king without winning a piece.
    const fenAfter = after("rn5r/pp1qk1p1/2pbp2p/3p3Q/3P4/2N5/PPP2PPP/R1B1R1K1 b - - 2 14", "g7g6");
    expect(exposedKing({ fenAfter, refutationUci: "h5g6", cpLoss: 530 })).toBe(true);
  });

  it("ne voit pas de roi exposé en finale, sans dame adverse", () => {
    const fenAfter = after("8/1k2p3/1p6/b1P5/8/3NB3/2r2PPP/1R1R2K1 b - - 0 33", "b7c6");
    expect(exposedKing({ fenAfter, refutationUci: "d3e5", cpLoss: 226 })).toBe(false);
  });
});

describe("motifNote", () => {
  it("nomme les motifs de l'exercice par leur nom consacré", () => {
    const move = { fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", bestUci: "d1d5", pv: ["d1d5"], tacticalMotifs: [] } as unknown as ReviewMove;
    expect(motifNote(move)).toBe("Motif : Pièce en prise.");
  });

  it("met d'abord le motif du problème choisi, avant ce que l'analyse y détecte", () => {
    const move = { fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", bestUci: "d1d5", pv: ["d1d5"], tacticalMotifs: [], puzzle: { id: "x", rating: 1300, theme: "discovered", setupUci: "" } } as unknown as ReviewMove;
    expect(motifNote(move)).toBe("Motif : Attaque à la découverte · Pièce en prise.");
  });

  it("parle d'un pion en prise quand le meilleur coup prend un pion que rien ne défend", () => {
    const move = { fenBefore: "4k2r/r2b1ppp/pN2pn2/1pp5/3P4/1P2PN2/1P3PPP/R3K2R w - - 0 1", bestUci: "d4c5", pv: ["d4c5"], tacticalMotifs: [] } as unknown as ReviewMove;
    expect(motifNote(move)).toContain("Pion en prise");
  });

  it("se tait sans motif reconnu", () => {
    const move = { fenBefore: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", bestUci: "e2e4", pv: ["e2e4"], tacticalMotifs: [] } as unknown as ReviewMove;
    expect(motifNote(move)).toBeNull();
  });
});

describe("punishThemes", () => {
  it("nomme la fourchette que la faute offre à l'adversaire", () => {
    const move = { fenAfter: "4k3/8/8/8/1n6/8/8/R3K3 b - - 0 1", refutationUci: "b4c2", refutationPv: ["b4c2", "e1d2", "c2a1"] } as unknown as ReviewMove;
    expect(punishThemes(move)).toContain("fork");
    expect(punishNote(move)).toMatch(/^Dans ta partie, l’adversaire pouvait enchaîner : .*fourchette/);
  });

  it("se contente du premier coup de la riposte dans une ancienne analyse", () => {
    const move = { fenAfter: "4k3/8/8/3r4/8/8/8/3N3K b - - 0 1", refutationUci: "d5d1" } as unknown as ReviewMove;
    expect(punishThemes(move)).toEqual(["hanging"]);
  });

  it("annonce le mat que la faute permet, et se tait sans riposte", () => {
    expect(punishThemes({ fenAfter: "4k3/8/8/8/8/8/8/4K3 b - - 0 1", refutationUci: "e8e7", evalAfterMate: 3 } as unknown as ReviewMove)).toContain("mate");
    expect(punishNote({ fenAfter: "4k3/8/8/8/8/8/8/4K3 b - - 0 1" } as unknown as ReviewMove)).toBeNull();
  });
});

describe("punishThemes devant un mat", () => {
  it("ne compte plus le matériel pris en route vers le mat", () => {
    const move = { fenAfter: "rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6", refutationUci: "c4f7", refutationPv: ["c4f7", "e8e7", "c3d5"], evalAfterMate: 2 } as unknown as ReviewMove;
    expect(punishThemes(move)).toEqual(["mate"]);
  });
});

describe("motifStats", () => {
  it("compte, sur les seules fautes, les motifs manqués et ceux offerts à l'adversaire", () => {
    const fault = { classification: "blunder", fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", bestUci: "d1d5", pv: ["d1d5"], tacticalMotifs: [], fenAfter: "4k3/8/8/8/1n6/8/8/R3K3 b - - 0 1", refutationUci: "b4c2", refutationPv: ["b4c2", "e1d2", "c2a1"] } as unknown as ReviewMove;
    const good = { ...fault, classification: "good" } as ReviewMove;
    const stats = motifStats([fault, good]);
    expect(stats.faults).toBe(1);
    expect(stats.missed).toEqual([{ id: "hanging", label: "Pièce ou pion en prise", count: 1 }]);
    expect(stats.offered.map((entry) => entry.id)).toContain("fork");
  });
});

describe("recurringMotifNote", () => {
  const move = { fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", bestUci: "d1d5", pv: ["d1d5"], tacticalMotifs: [] } as unknown as ReviewMove;
  const hanging = (count: number) => ({ faults: 14, missed: [{ id: "hanging" as const, label: "Pièce ou pion en prise", count }] });

  it("dit qu'un motif revient quand il était dans au moins trois fautes", () => {
    expect(recurringMotifNote(move, hanging(5))).toBe("Ce motif revient : il était dans 5 de tes 14 fautes. Le chercher d’abord t’évite d’y retomber.");
  });

  it("se tait sous trois fautes ou quand le motif de l'exercice n'est pas compté", () => {
    expect(recurringMotifNote(move, hanging(2))).toBeNull();
    expect(recurringMotifNote(move, { faults: 14, missed: [{ id: "fork", label: "Fourchette", count: 6 }] })).toBeNull();
  });
});

describe("solutionExplanation d'une promotion", () => {
  it("ne justifie pas la promotion par la menace d'un pion", () => {
    expect(solutionExplanation("6R1/7P/n1p5/1rk1p3/8/3p4/5PPK/8 w - - 3 44", "h7h8q", ["h7h8q", "a6b4", "h8h6"])).toBe("h8=Q en promouvant en dame.");
  });
});

describe("solutionExplanation d'un coup calme", () => {
  it("dit que le coup pare une menace de mat", () => {
    expect(solutionExplanation("rn3kn1/pQ3b1p/2pb3q/8/4p3/2NP4/PPP2PPP/R4RK1 w - - 1 22", "h2h3")).toBe("h3 : pare la menace de mat en h2.");
  });

  it("nomme le coup de rupture contre la chaîne de pions", () => {
    expect(solutionExplanation("rnbqkb1r/pp2nppp/2p1p3/4P3/3P4/5N2/PPP3PP/RNBQKB1R b KQkq - 2 6", "c6c5")).toBe("c5 : coup de rupture contre le pion d4.");
  });

  it("ne redit pas qu'une pièce prise était sans défenseur", () => {
    expect(solutionExplanation("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", "d1d5")).toBe("Rxd5 pour capturer un cavalier.");
  });
});

describe("solutionExplanation devant un mat", () => {
  it("annonce le mat que la ligne force plutôt que le pion pris en route", () => {
    expect(solutionExplanation("rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6", "c4f7", ["c4f7", "e8e7", "c3d5"])).toBe("Bxf7+ force le mat en 2.");
  });

  it("garde l'explication habituelle quand la ligne ne mate pas", () => {
    expect(solutionExplanation("rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6", "c4f7", ["c4f7", "e8e7"])).not.toContain("mat");
  });
});

describe("countPlayedTactics", () => {
  const FORK = { fenBefore: "4k3/8/3q1r2/8/8/2N5/8/4K3 w - - 0 1", uci: "c3e4", bestUci: "c3e4", pv: ["c3e4", "d6e7", "e4f6"] };
  const played = (fields: Partial<ReviewMove>) => ({ tacticalMotifs: [], ...FORK, ...fields }) as unknown as ReviewMove;
  const quiet = played({ fenBefore: "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1", uci: "e2e4", bestUci: "e2e4", pv: ["e2e4"] });

  it("compte la tactique que le joueur a jouée, pas celle qu'il a manquée", () => {
    expect(countPlayedTactics([played({})])).toBe(1);
    expect(countPlayedTactics([played({ uci: "c3b5" })])).toBe(0);
  });

  it("compte une fois celle qui dure plusieurs coups de suite", () => {
    expect(countPlayedTactics([played({}), played({})])).toBe(1);
    expect(countPlayedTactics([played({}), quiet, played({})])).toBe(2);
  });

  it("ignore la pièce simplement en prise", () => {
    expect(countPlayedTactics([played({ fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", uci: "d1d5", bestUci: "d1d5", pv: ["d1d5"] })])).toBe(0);
  });
});

describe("fourchette : seulement quand le coup à trouver la donne", () => {
  const own = (fenBefore: string, pv: string[], fields: Partial<ReviewMove> = {}) =>
    ({ tacticalMotifs: [], fenBefore, fenAfter: fenBefore, uci: "a2a3", bestUci: pv[0], pv, cpLoss: 200, ...fields }) as unknown as ReviewMove;
  // Bxf6 Qxf6 Nd5 Qg6 Nc7: the knight forks the rooks two moves later.
  const LATER = ["r1bqr1k1/pp1p1pp1/5n1p/4p1B1/2Q5/2N5/PPP2PPP/3R1RK1 w - - 0 14", ["g5f6", "d8f6", "c3d5", "f6g6", "d5c7", "d7d6", "c4d3"]] as const;

  it("ne nomme pas celle qui vient deux coups plus tard", () => {
    expect(solutionThemes(LATER[0], LATER[1][0], [...LATER[1]])).toContain("fork");
    expect(exerciseThemes(own(LATER[0], [...LATER[1]]))).not.toContain("fork");
  });

  it("la garde sur un problème, joué jusqu’au bout de sa ligne", () => {
    expect(exerciseThemes(own(LATER[0], [...LATER[1]], { puzzle: { theme: "fork" } } as Partial<ReviewMove>))).toContain("fork");
  });

  it("n’en voit pas dans l’échec d’une dame reprise aussitôt", () => {
    const fen = "2kr4/pp3p2/n1p2q1p/2b1rp2/6P1/P1N2QP1/1PP1NP2/2K2R1R w - - 0 20";
    expect(solutionThemes(fen, "h1h5", ["h1h5", "a6c7", "h5f5", "e5f5", "f3f5", "f6f5", "g4f5", "d8e8"])).not.toContain("fork");
  });

  it("la nomme quand le coup lui-même attaque les deux pièces", () => {
    expect(exerciseThemes(own("4k3/8/3q1r2/8/8/2N5/8/4K3 w - - 0 1", ["c3e4", "d6e7", "e4f6"]))).toContain("fork");
  });
});
