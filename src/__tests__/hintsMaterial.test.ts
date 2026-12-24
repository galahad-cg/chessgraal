import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { opponentMoveCost, replyExplanation, lineWalkthrough, materialComparison, positionalDamage } from "../lib/hints";

describe("position déjà perdue", () => {
  it("dit qu'il n'y a plus de bon coup quand même le meilleur coup du moteur est très négatif", () => {
    const steps = lineWalkthrough("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", ["e4d5", "g8f6", "c2c4"], -450, { opponentFirst: true, bestCp: -420 });
    expect(steps?.[steps.length - 1].text).toContain("Il ne reste que des coups moins mauvais");
  });
});

describe("capture laissée par l'adversaire", () => {
  it("signale la tour que le roi pouvait prendre sans le faire", () => {
    expect(replyExplanation("8/8/4Rk2/8/4Bp2/5P1p/7K/8 b - - 0 1", "f6f7")).toContain("il pouvait prendre ta tour e6");
  });
});

describe("bilan matériel comparé", () => {
  const fen = "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
  it("chiffre l'écart quand le coup refusé coûte plus que le meilleur", () => {
    // Best move: exd5 (+1) then Qxd5 (+0); refused move: a3 then dxe4 (−1).
    const text = materialComparison(fen, "a2a3", ["d5e4", "b1c3"], ["e4d5", "d8d5", "b1c3"]);
    expect(text?.text).toBe("Ça te coûte 1 point.");
  });
  it("nomme la pièce perdue par sa case sur l'échiquier montré, pas par celle où elle est prise plus loin", () => {
    // Kf1?, then d4 and exd4: the pawn the player sees is on d2.
    const text = materialComparison("4k3/8/8/R3p3/8/8/3P4/4K3 w - - 0 1", "e1f1", ["e8e7", "d2d4", "e5d4"], ["a5e5", "e8d7", "e5d5", "d7e6"]);
    expect(text?.text).toContain("Ton pion d2 tombe.");
  });
  it("ne promet plus un gain que l'écart de score dément, sans taire une perte réelle", () => {
    // The knight on e5 hangs: dxe5 wins 3 points, but a 50 cp gap says a3 wins it too, later.
    const hanging = "rnbqkb1r/pppppppp/8/4n3/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1";
    const line = ["a2a3", ["a7a6"], ["d4e5", "a7a6"]] as const;
    expect(materialComparison(hanging, line[0], [...line[1]], [...line[2]], 50)).toBeNull();
    expect(materialComparison(hanging, line[0], [...line[1]], [...line[2]], 150)?.text).toBe("Rien de perdu, mais il y avait 3 points à gagner.");
    expect(materialComparison(fen, "a2a3", ["d5e4"], ["e4d5", "a7a6"], 20)?.text).toBe("Ça te coûte 1 point.");
  });
  it("dit ce qui tombe quand la réponse citée seule n'explique pas la perte", () => {
    const before = "r1bqkbnr/ppp1p1pp/2n2p2/3p4/3P1B2/3BP3/PPP2PPP/RN1QK1NR b KQkq - 1 4";
    const after = new Chess(before);
    after.move("e5");
    const pv = ["d1h5", "g7g6", "d3g6", "h7g6", "h5h8", "e5f4", "h8g8", "c8f5"];
    const material = materialComparison(before, "e7e5", pv, ["c8e6", "a2a3", "d8d7", "g1f3", "e8c8", "e1g1"]);
    expect(material?.text).toBe("Ton pion g7 puis ta tour h8 tombent, contre un fou f4. Ça te coûte 3 points.");
    const text = replyExplanation(after.fen(), "d1h5", pv, { playedCp: -168, bestCp: -73 }, undefined, { playedTo: "e5", material });
    expect(text).not.toContain("tombent");
  });
  it("ne raconte pas un échange de dames, seulement ce qu'il reste à perdre", () => {
    const start = "r2qk3/8/8/8/8/8/P7/3QK3 w - - 0 1";
    expect(materialComparison(start, "e1e2", ["d8d1", "e2d1", "a8a2"], ["d1d8", "a8d8", "a2a3", "d8d3"])?.text).toBe("Ton pion a2 tombe. Ça te coûte 1 point.");
  });
  it("ne dit plus “il a mieux” quand la ligne prend justement cette pièce", () => {
    const rook = "6k1/p2r4/8/8/8/8/7P/3Q2K1 w - - 0 1";
    const scores = { playedCp: -300, bestCp: 0 };
    expect(replyExplanation(rook, "h2h3", ["h2h3", "a7a6", "g1h2"], scores)).toContain("il a mieux");
    expect(replyExplanation(rook, "h2h3", ["h2h3", "a7a6", "d1d7"], scores)).not.toContain("il a mieux");
  });
  describe("reprise qui abîme la position", () => {
    const before = "r1b1k2r/pp2ppbp/2p3p1/4n3/5B2/2N2B1P/PPP2PP1/R4RK1 w kq - 0 14";
    const after = "r1b1k2r/pp2ppbp/2p3p1/4n3/5B2/2N2B1P/PPP2PP1/3R1RK1 b kq - 1 14";
    const pv = ["e5f3", "g2f3", "c8h3", "f1e1", "h3f5"];
    const bestPv = ["f3e2", "c8f5", "a1c1", "e5d7"];
    const scores = { playedCp: -427, bestCp: -140 };
    const material = materialComparison(before, "a1d1", pv, bestPv);

    it("nomme les pions doublés et le roi découvert plutôt que le retard", () => {
      const text = replyExplanation(after, "e5f3", pv, scores, undefined, { playedTo: "d1", material, before: { fen: before, uci: "a1d1", bestUci: "f3e2" } });
      expect(text).toContain("Tu reprends gxf3, mais tes pions se doublent sur la colonne f et ton roi se découvre.");
      expect(text).not.toContain("retard");
    });

    it("nomme le pion mangé après l’échange, sans compter le fou repris", () => {
      expect(material?.text).toBe("Ton pion h3 tombe. Ça te coûte 1 point.");
    });

    it("se tait sur un dégât que le meilleur coup subit aussi", () => {
      const context = { playedTo: "d1", material, before: { fen: before, uci: "a1d1", bestUci: "a2a3" } };
      expect(replyExplanation(after, "e5f3", pv, scores, undefined, context)).not.toContain("se doublent");
    });

    it("reste un simple échange quand le pion qui reprend ne double rien et laisse le roi couvert", () => {
      const quiet = "r3k3/8/2n5/8/3N4/2P5/5PPP/R5K1 b - - 0 1";
      expect(replyExplanation(quiet, "c6d4", ["c6d4", "c3d4"], { playedCp: 100, bestCp: 300 })).toContain("Tu reprends cxd4, simple échange.");
    });
  });
  it("cite le meilleur coup seulement s'il change le matériel", () => {
    // Best move: exd5 (+1) then a6; refused move: a3 then dxe4 (−1).
    expect(materialComparison(fen, "a2a3", ["d5e4"], ["e4d5", "a7a6"])?.text).toBe("Ça te coûte 1 point, le meilleur te fait gagner 1 point.");
  });
  describe("échange en cours au bout de la ligne", () => {
    const pawnLeft = "rnbqkbnr/ppp2ppp/4p3/8/2pPP3/8/PP3PPP/RNBQKBNR w KQkq - 0 5";
    const best = ["f1c4", "g8f6", "b1c3", "f8b4"];
    it("attend la reprise : Fb4+ Fd2 Fxd2+ ne coûte pas un fou", () => {
      expect(materialComparison(pawnLeft, "e4e5", ["f8b4", "c1d2", "b4d2", "d1d2", "b8c6"], best)?.text).toBe("Au final, le matériel s’équilibre, mais il y avait 1 point à gagner.");
    });
    it("garde “rien de perdu” quand rien n'a été pris", () => {
      expect(materialComparison(pawnLeft, "a2a3", ["a7a6"], ["f1c4", "a7a6"])?.text).toBe("Rien de perdu, mais il y avait 1 point à gagner.");
    });
    it("se tait si la ligne s'arrête avant la reprise", () => {
      expect(materialComparison(pawnLeft, "e4e5", ["f8b4", "c1d2", "b4d2"], best)).toBeNull();
    });
    it("ne raconte pas la prise que le joueur peut reprendre, et ne dit pas l'échec deux fois", () => {
      const candidate = "rnbqkbnr/ppp2ppp/4p3/4P3/2pP4/8/PP3PPP/RNBQKBNR b KQkq - 0 5";
      const text = replyExplanation(candidate, "f8b4", ["f8b4", "c1d2", "b4d2", "d1d2"], { playedCp: -21, bestCp: 58 });
      expect(text).not.toContain("prend ton fou");
      expect(text).not.toContain("avec échec");
      expect(text).toContain("Il répond Bb4+, sans rien menacer d’autre.");
    });
    it("ne dit pas qu'une réponse est inoffensive quand l'écart de score dit le contraire", () => {
      const candidate = "rnbqkbnr/ppp2ppp/4p3/4P3/2pP4/8/PP3PPP/RNBQKBNR b KQkq - 0 5";
      const text = replyExplanation(candidate, "f8b4", ["f8b4", "c1d2", "b4d2", "d1d2"], { playedCp: -300, bestCp: 58 });
      expect(text).toContain("Il répond Bb4+.");
    });
  });
  it("se tait quand l'écart est nul", () => {
    expect(materialComparison(fen, "a2a3", ["a7a6"], ["a2a4", "a7a6"])).toBeNull();
  });
});

describe("opponentMoveCost", () => {
  const calm = (scoreCp: number) => ({ scoreCp, mate: null });

  it("chiffre ce que le coup lui coûte, ou dit qu'il ne lui coûte rien", () => {
    expect(opponentMoveCost("Qxc3", calm(285), calm(0))).toBe("Tu joues Qxc3 à sa place : grosse erreur. À toi de la punir.");
    expect(opponentMoveCost("Qxc3", calm(100), calm(0))).toBe("Tu joues Qxc3 à sa place : ce n’est pas son meilleur coup. À toi d’en profiter.");
    expect(opponentMoveCost("Qxc3", calm(285), calm(-260))).toBe("Tu joues Qxc3 à sa place : c’est presque aussi bon. À toi de répondre.");
  });

  it("ne mêle pas mat et centipions, et ne donne pas la réponse", () => {
    expect(opponentMoveCost("Qxc3", calm(285), { scoreCp: 0, mate: 3 })).toBe("Tu joues Qxc3 à sa place : là, tu as un mat. À toi de le trouver.");
    expect(opponentMoveCost("Qxc3", calm(285), { scoreCp: 0, mate: -2 })).toBe("Tu joues Qxc3 à sa place : il a un mat en vue. À toi de te défendre.");
    expect(opponentMoveCost("Qxc3", { scoreCp: 0, mate: 4 }, calm(-300))).toBe("Tu joues Qxc3 à sa place. À toi de répondre.");
  });
});

describe("positionalDamage", () => {
  it("nomme la paire de fous cédée, que le fou prenne ou se fasse prendre", () => {
    const fen = "r1b1k2r/pp2ppbp/2p3p1/4n3/5B2/2N2B1P/PPP2PP1/R4RK1 w kq - 0 14";
    expect(positionalDamage(fen, "f4e5", "a1e1", ["g7e5"])).toBe("tu cèdes la paire de fous");
    const chased = "rnbqkb1r/pppppppp/8/8/3P2n1/4B3/PPP1PPPP/RN1QKBNR w KQkq - 0 3";
    expect(positionalDamage(chased, "h2h3", "e3f4", ["g4e3", "f2e3"])).toBe("tu cèdes la paire de fous");
  });

  it("ne reproche pas la paire de fous si le meilleur coup la cède aussi", () => {
    const chased = "rnbqkb1r/pppppppp/8/8/3P2n1/4B3/PPP1PPPP/RN1QKBNR w KQkq - 0 3";
    expect(positionalDamage(chased, "h2h3", "a2a3", ["g4e3", "f2e3"])).toBeNull();
  });

  it("nomme la case qu'aucun pion ne peut plus défendre, si la ligne y installe un cavalier", () => {
    const fen = "r1bqkb1r/pp2pppp/2np1n2/8/4P3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 6";
    expect(positionalDamage(fen, "c2c4", "a2a3", ["c6d4"])).toBe("plus aucun pion ne peut chasser son cavalier de d4");
    expect(positionalDamage(fen, "c2c4", "a2a3", ["a7a6"])).toBeNull();
    expect(positionalDamage(fen, "c2c3", "a2a3", ["c6d4"])).toBeNull();
  });

  it("nomme la colonne ouverte à une tour adverse, pas celle que ta tour conteste", () => {
    const fen = "4r1k1/pp3ppp/8/3p4/4P3/8/PPP2PPP/R5K1 w - - 0 1";
    expect(positionalDamage(fen, "e4d5", "f2f3", ["e8e2"])).toBe("tu ouvres la colonne e à sa tour e8");
    expect(positionalDamage("4r1k1/pp3ppp/8/3p4/4P3/8/PPP2PPP/4R1K1 w - - 0 1", "e4d5", "f2f3", ["e8e1"])).toBeNull();
  });

  it("nomme le pion passé que la ligne pousse", () => {
    expect(positionalDamage("7r/R7/2pkp3/3p4/8/2P4P/P4PPK/2n5 b - - 0 31", "h8h4", "e6e5", ["g2g4", "h4h8", "g4g5", "c1e2"])).toBe("son pion passé g2 file vers la promotion");
  });

  it("dit ce que le roi perd", () => {
    expect(positionalDamage("r2qkb1r/p1p2ppp/4p3/3p2P1/3PbP2/4PN1P/PP6/R1BQK2R b KQkq - 0 14", "e8e7", "h7h6")).toBe("ton roi ne pourra plus roquer");
    expect(positionalDamage("r1bqk2r/pp2bppp/2np1n2/8/4P3/3B4/PPP1NPPP/RNBQK2R w KQkq - 4 7", "h1g1", "c2c4")).toBe("tu renonces au petit roque");
    expect(positionalDamage("r1bq1rk1/p3bppp/n1p1p3/1p1nP3/3P4/2PB1NP1/PP1B3P/RN1QK2R b KQ - 0 11", "g7g5", "c6c5")).toBe("ce pion couvrait ton roi");
  });

  it("ne reproche pas au coup un défaut que le meilleur coup a aussi", () => {
    expect(positionalDamage("r1bq1rk1/p3bppp/n1p1p3/1p1nP3/3P4/2PB1NP1/PP1B3P/RN1QK2R b KQ - 0 11", "g7g5", "h7h6")).not.toBe("ce pion couvrait ton roi");
  });

  it("voit le pion isolé et le cavalier au bord", () => {
    expect(positionalDamage("4k2r/r2b1p2/pN2pn2/1p2N1p1/3p3p/1P2PP2/1P4PP/R1R3K1 w k - 0 19", "e3d4", "b6d7")).toBe("ton pion d4 se retrouve isolé");
    expect(positionalDamage("r1bq1rk1/ppp2ppp/2nbpn2/3P2B1/8/2N2N2/PPP1QPPP/R4RK1 b - - 0 10", "c6a5", "c6e7")).toBe("ton cavalier a5 touche peu de cases");
  });

  it("ne dit rien d'une dame gênée par ses propres pièces", () => {
    expect(positionalDamage("r1bqk2r/2ppn1pp/p1nb1p2/4p3/Np2P3/1B1P1N2/PPPB1PPP/R2Q1RK1 w kq - 2 10", "d1e2", "c2c4")).toBeNull();
  });

  it("remplace la phrase vague dans la bulle", () => {
    const pv = ["c1d2","e7e8","d1a4","d8d7","a4d7","e8d7","f3e5","d7e8","h1g1","h7h6","a1c1","h6g5","c1c7","f7f6","e5c6","g5f4","e3f4","h8h3","d2b4","g7g6","b4f8","e8f8","e1f2","h3h2","f2e3","h2c2"];
    const context = { playedTo: "e7", before: { fen: "r2qkb1r/p1p2ppp/4p3/3p2P1/3PbP2/4PN1P/PP6/R1BQK2R b KQkq - 0 14", uci: "e8e7", bestUci: "h7h6" } };
    expect(replyExplanation("r2q1b1r/p1p1kppp/4p3/3p2P1/3PbP2/4PN1P/PP6/R1BQK2R w KQ - 1 15", pv[0], pv, { playedCp: 76, bestCp: 246 }, undefined, context)).toContain("Rien ne tombe tout de suite, mais ton roi ne pourra plus roquer.");
  });
});

describe("perte annoncée seulement si elle est forcée", () => {
  const fen = "r4rk1/pQ3p2/3P3p/1N4p1/6q1/1P6/P5P1/3R2K1 w - - 0 1";
  it("ne dit pas qu'un cavalier tombe quand la ligne ne le déplace pas alors qu'il pouvait fuir", () => {
    // 1.Rb1 a6 2.Re1 axb5: the shallow line leaves the attacked knight there, but 2.Nc7 saves it.
    expect(materialComparison(fen, "d1b1", ["a7a6", "b1e1", "a6b5"], ["b7d5", "a7a6", "b5c7", "a8c8"])).toBeNull();
  });
});
