import { describe, it, expect } from "vitest";
import { solutionExplanation, solutionThemes } from "../lib/hints";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("solutionExplanation : motifs tactiques", () => {
  it("mentionne une pièce piégée", () => {
    expect(solutionExplanation("n3k3/2p5/B7/P7/8/8/8/4K3 w - - 0 1", "a6b7")).toContain("pièce piégée");
  });

  it("mentionne la menace de mat du couloir", () => {
    expect(solutionExplanation("6k1/5ppp/8/N7/8/8/8/R5K1 w - - 0 1", "a5b3")).toContain("menace de mat du couloir");
  });

  it("ne mentionne aucun motif extra sur un coup sans rapport", () => {
    expect(solutionExplanation("n3k3/2p5/B7/8/8/8/8/4K3 w - - 0 1", "a6b7") ?? "").not.toContain("piégée");
  });
});

describe("solutionExplanation : échanges, reprises et fianchetto", () => {
  it("nomme un échange de dames au lieu d'une capture", () => {
    expect(solutionExplanation("3k4/8/8/8/8/3q4/8/3QK3 b - - 0 1", "d3d1")).toContain("pour échanger les dames");
  });

  it("parle de reprise quand on reprend la pièce qu'on vient de perdre", () => {
    expect(solutionExplanation("r2k4/8/8/8/8/8/6K1/3q3R w - - 0 1", "h1d1")).toContain("pour reprendre la dame");
  });

  it("ne parle pas de reprise quand la prise rapporte plus que le matériel perdu (un pion de retard, un cavalier pris)", () => {
    // 4.dxe5 Fxf3: Black is a pawn down and takes a knight (the move is also an exchange of equal pieces): not “pour reprendre le cavalier”.
    const text = solutionExplanation("rn1qkbnr/ppp2ppp/2p5/4P3/2B3b1/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4", "g4f3") ?? "";
    expect(text).not.toContain("reprendre");
  });

  it("annonce le fianchetto", () => {
    expect(solutionExplanation(START, "g2g3")).toContain("prépare le fianchetto du fou");
    expect(solutionExplanation("rnbqkbnr/pppppppp/8/8/8/6P1/PPPPPP1P/RNBQKBNR w KQkq - 0 1", "f1g2")).toContain("fianchetto");
  });
});

describe("solutionExplanation sur des parties réelles", () => {
  it("annonce la promotion même sans gain concret", () => {
    expect(solutionExplanation("6k1/PQ3p1p/3bb1np/3p4/5P2/6K1/2B3PP/8 w - - 1 36", "a7a8q")).toContain("en promouvant en dame");
  });

  it("ne parle pas de fourchette quand l'échec vient d'une autre pièce (échec à la découverte)", () => {
    const text = solutionExplanation("2r4r/1bq1nk2/p3pnp1/3p2Q1/8/1P4P1/P1p1PPB1/2KR3R b - - 1 25", "c2d1n") ?? "";
    expect(text).not.toContain("fourchette");
    expect(text).toContain("échec à la découverte");
  });
});

describe("solutionExplanation : coups calmes", () => {
  const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  it("compte la reprise dans le gain et nomme la pièce jouée sans sa case d'arrivée", () => {
    const fen = "rn1qkbnr/ppp2ppp/3p4/4P3/4P3/5b2/PPP2PPP/RNBQKB1R w KQkq - 0 5";
    const text = solutionExplanation(fen, "d1f3", ["d1f3", "d6e5", "f1c4", "d8d7", "b1c3", "g8f6"]);
    expect(text).toContain("après sa réponse, tu gagnes 2 points de matériel");
    expect(text).not.toContain("à l'abri");
  });

  it("varie sa phrase d'une position à l'autre, sans changer pour un même coup", () => {
    const moves = ["a2a3", "h2h3", "a2a4", "h2h4", "b2b3", "g2g3"];
    const texts = moves.map((uci) => solutionExplanation(START, uci)?.replace(/^\S+ : /, ""));
    expect(new Set(texts).size).toBeGreaterThan(1);
    expect(solutionExplanation(START, "a2a3")).toBe(solutionExplanation(START, "a2a3"));
  });

  it("raccorde une prise et une raison à verbe par “et”, sans deux-points", () => {
    const text = solutionExplanation("4k3/8/8/3pp3/2N5/8/8/4K3 w - - 0 1", "c4e5", undefined, true);
    expect(text).toMatch(/^Nxe5 pour capturer un pion et met ton cavalier à l'abri/);
    expect(text).not.toContain(" : ");
  });

  it("donne le but d'un coup sans menace, pour les deux camps", () => {
    expect(solutionExplanation(start, "e2e4", undefined, true)).toBe("e4 : occupe le centre.");
    expect(solutionExplanation(start, "g1f3", undefined, true)).toBe("Nf3 : développe le cavalier.");
    expect(solutionExplanation("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", "e7e5", undefined, true)).toBe("e5 : occupe le centre.");
    expect(solutionExplanation("r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1", "e1g1", undefined, true)).toBe("O-O : met le roi à l'abri et active la tour.");
    expect(solutionExplanation("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", "a1d1", undefined, true)).toBe("Rd1 : prend la colonne ouverte.");
  });

  it("ne redit pas que le coup est le meilleur, la phrase d'avant s'en charge", () => {
    expect(solutionExplanation(start, "e2e4")).toBe("e4 : occupe le centre.");
  });

  it("n'invente pas de but à un coup qui n'en a pas de reconnu", () => {
    expect(solutionExplanation(start, "h2h3", undefined, true)).toBe("h3.");
    expect(solutionExplanation(start, "h2h3")).toMatch(/rien de spectaculaire|coup d’éclat|paie pas de mine|rien de brillant/);
  });
});

describe("solutionExplanation : échange en cours", () => {
  const fen = "rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2";
  it("une prise qui suit une prise sur la même case poursuit l’échange au lieu de répéter “pour capturer”", () => {
    expect(solutionExplanation(fen, "d4e5", undefined, true)).toContain("pour capturer un pion");
    expect(solutionExplanation(fen, "d4e5", undefined, true, "e5")).toContain("pour poursuivre l’échange en e5");
    expect(solutionExplanation(fen, "d4e5", undefined, true, "f3")).toContain("pour capturer un pion");
  });
});

describe("solutionExplanation : coup tranquille sans motif", () => {
  it("dit quelle pièce le coup vient protéger quand rien ne la défendait", () => {
    expect(solutionExplanation("4k3/8/8/8/3P4/2N5/8/4K3 w - - 0 1", "c3e2", undefined, true)).toBe("Ne2 : protège le pion d4, que rien ne défendait.");
  });

  it("dit le repli d'une pièce plutôt que de se taire", () => {
    expect(solutionExplanation("4k3/8/8/8/8/2N5/8/4K3 w - - 0 1", "c3e2", undefined, true)).toBe("Ne2 : recule le cavalier.");
  });
});

describe("solutionThemes : déviation plus loin dans la combinaison", () => {
  it("voit la tour déviée de f7 dans le mat à l’étouffée", () => {
    const line = ["f7h6", "g8h8", "d5g8", "f8g8", "h6f7"];
    expect(solutionThemes("1r3rk1/5Npp/5p2/1p1Qp3/p2p4/P2n3P/1q3PPK/R1n2R2 w - - 2 31", "f7h6", line)).toContain("deflection");
  });
});

describe("coup intermédiaire : une prise remise à plus tard", () => {
  it("la reprise attendue là où l'adversaire vient de prendre, remise après un échange de dames", () => {
    const fen = "r2qr1k1/1p3ppp/p4n2/8/Pb3P2/1P1Q3P/1BP1N1P1/2KR3R b - - 0 18";
    const line = ["d8d3", "d1d3", "e8e2"];
    expect(solutionThemes(fen, "d8d3", line, "e2")).toContain("intermezzo");
    expect(solutionExplanation(fen, "d8d3", line, false, "e2")).toContain("coup intermédiaire : cette prise d’abord, le cavalier en e2 se prendra ensuite");
    // Without the opponent's capture, the same line is no intermediate move: the knight on e2 was not waiting to be taken back.
    expect(solutionThemes(fen, "d8d3", line)).not.toContain("intermezzo");
  });
  it("une poussée de pion avant de reprendre le cavalier", () => {
    const fen = "5R2/8/2p1Pnr1/1p6/p2P1k2/P1P5/1P6/4K3 w - - 0 63";
    const line = ["e6e7", "f4e3", "f8f6"];
    expect(solutionExplanation(fen, "e6e7", line, false, "f6")).toContain("e7 : coup intermédiaire : le cavalier en f6 peut attendre, il se prendra ensuite");
  });
  it("prend le cavalier e4 d’abord, le cavalier h4 se prendra ensuite", () => {
    const fen = "r2q1rk1/pp1bb1pp/n1pp4/5p2/2PPN2N/P2B4/1P3PPP/R1BQR1K1 b - - 0 13";
    const line = ["f5e4", "d3e4", "e7h4"];
    // The opponent had not just captured on h4: the capture is put off, but no intermediate move is named.
    expect(solutionThemes(fen, line[0], line)).not.toContain("intermezzo");
    const text = solutionExplanation(fen, line[0], line);
    expect(text).toContain("cette prise d’abord, le cavalier en h4 se prendra ensuite");
    expect(text).not.toContain("coup intermédiaire");
  });

  it("laisse l’élimination du défenseur quand la première prise ôte la garde de la case", () => {
    // Qxd4 takes the queen that guarded c4: Nxc4 then follows a removal, not a capture put off.
    const fen = "8/p6k/3n3p/P7/2PQ3P/1p1q2P1/1B5K/8 b - - 1 49";
    const line = ["d3d4", "b2d4", "d6c4"];
    expect(solutionThemes(fen, line[0], line)).not.toContain("intermezzo");
  });

  it("glisse une menace avant de prendre la tour a1", () => {
    const fen = "rnb1k2r/ppQ2ppp/4p3/8/3P4/3B4/PqP1K2P/RN4NR b kq - 0 13";
    const line = ["b8c6", "g1f3", "b2a1"];
    expect(solutionExplanation(fen, line[0], line)).toContain("Nc6 : la tour en a1 peut attendre, elle se prendra ensuite, car elle est piégée");
  });

  it("le voit plus loin dans la ligne, avant la reprise", () => {
    const fen = "3r1k2/2q1pp2/p5p1/1p4P1/8/4Q3/PPPR4/2K5 w - - 1 29";
    const line = ["e3c3", "c7c3", "d2d8", "f8g7", "b2c3"];
    expect(solutionThemes(fen, "e3c3", line)).toContain("intermezzo");
    expect(solutionExplanation(fen, "e3c3", line)).toContain("ensuite Rxd8+, coup intermédiaire : cette prise avant de reprendre la dame en c3");
  });

  it("dit une déviation, pas un coup intermédiaire, quand l'échec attire la tour qui gardait la dame", () => {
    const fen = "3r2k1/p4pp1/5p1p/8/2Q1qP2/P5P1/1P3P1P/2R3K1 b - - 0 26";
    const line = ["d8d1", "c1d1", "e4c4"];
    expect(solutionThemes(fen, "d8d1", line, "c4")).not.toContain("intermezzo");
    const text = solutionExplanation(fen, "d8d1", line, false, "c4");
    expect(text).toContain("déviation");
    expect(text).not.toContain("coup intermédiaire");
  });

  it("ne le dit pas d’une prise qui mate au bout d’une attaque", () => {
    const fen = "2R5/p3RNpk/6pp/8/5nK1/5rP1/PP3r1P/8 b - - 14 32";
    const line = ["h6h5", "g4g5", "f4e6", "e7e6", "f3f5", "g5h4", "f2h2"];
    expect(solutionThemes(fen, line[0], line)).not.toContain("intermezzo");
  });
});

describe("mat après une pièce déviée", () => {
  it("ne dit pas que le mat frappe le fou attiré : il a quitté la colonne", () => {
    const fen = "2r3k1/2Q2ppp/4b3/p2p4/3q4/1P6/P1P5/1K2R3 w - - 1 28";
    const line = ["c7c8", "e6c8", "e1e8"];
    expect(solutionThemes(fen, line[0], line)).not.toContain("attraction");
    expect(solutionExplanation(fen, line[0], line)).not.toContain("attire");
  });
  it("lit la tour qui faisait écran à la dame : surcharge plus loin dans la ligne", () => {
    const fen = "r7/pppn2k1/1n1p2pp/3P2r1/2P2p1q/1P1BQ1N1/P4P1P/R4R1K w - - 0 23";
    const line = ["e3e7", "g7h8", "d3g6", "g5g6", "e7h4"];
    expect(solutionThemes(fen, line[0], line)).toContain("overload");
  });
});

describe("clouage dans la ligne", () => {
  it("Qb3 cloue le cavalier d5 sur le roi, que la ligne prend ensuite", () => {
    const line = ["c3d5", "f6d5", "d1b3", "c7c6", "f4d5", "c6d5", "b3b4"];
    expect(solutionThemes("r1bq1rk1/ppp3p1/5n1p/3n1p1P/1b2pN2/2N3P1/PP1PPPB1/R1BQK2R w KQ - 0 12", "c3d5", line)).toContain("pin");
  });

  it("Rg5 cloue la dame sur le roi : elle doit se donner pour la tour", () => {
    const line = ["f5h5", "h3g2", "h5g5", "g3g5", "h6g5"];
    expect(solutionThemes("6k1/pp4p1/4p2p/3p1r2/8/6QK/PP6/8 b - - 2 39", "f5h5", line)).toContain("pin");
  });

  it("une dame qui peut prendre la dame clouante sans perte n'est pas clouée", () => {
    const line = ["d3d4", "f5f4", "d4e5", "d6e5", "g3f4"];
    expect(solutionThemes("8/1b4k1/pN1p2p1/1p2qr1p/3rnN1P/3Q2P1/PP6/1K2R2R w - - 8 28", "d3d4", line)).not.toContain("pin");
  });
});

describe("attaque à la découverte dans la ligne", () => {
  it("le cavalier prend en d5 et ouvre la diagonale du fou e7 vers le fou g5", () => {
    const line = ["f6d5", "d4d5", "e7g5"];
    expect(solutionThemes("r2q1rk1/pp1bbppp/5n2/3N2B1/3Q4/5BP1/PP2PP1P/R4RK1 b - - 0 14", "f6d5", line)).toContain("discovered");
  });
  it("pas de découverte quand c'est la même dame qui avance puis prend", () => {
    const line = ["b7c6", "d8d7", "c6a8"];
    expect(solutionThemes("r2qkr2/1Qp1bp1p/p4p2/1p2n3/4N3/1bP4P/PP3PP1/R3R1K1 w q - 0 19", "b7c6", line)).not.toContain("discovered");
  });
  it("pas de découverte quand la dame née de la promotion prend sur la colonne du pion", () => {
    const line = ["f3f8", "h8h7", "e7e8q", "e6e2", "e8e2"];
    expect(solutionThemes("7k/1p2P1p1/p1p1q3/2b3p1/3p2P1/5Q1P/4N1K1/8 w - - 1 41", "f3f8", line)).not.toContain("discovered");
  });
});

describe("attraction : la pièce attirée est frappée ensuite", () => {
  it("le sacrifice que le roi prend, suivi d'un échec sur sa case, est une attraction dite comme un échec", () => {
    const fen = "r1q1r1k1/pppb1ppp/3b4/3P2RQ/2B5/7P/PP3PP1/R1B3K1 w - - 3 16";
    const line = ["g5g7", "g8g7", "c1h6", "g7h8", "h5f7"];
    expect(solutionThemes(fen, "g5g7", line)).toContain("attraction");
    expect(solutionExplanation(fen, "g5g7", line)).toContain("sacrifice qui attire le roi adverse en g7, où Bh6+ le met en échec");
  });
  it("le sacrifice qui vient plus loin dans la ligne est nommé", () => {
    const fen = "8/5ppk/4p3/p6q/1bNPpQ1p/1P2P1P1/5P1P/6K1 b - - 3 32";
    const line = ["h5d1", "g1g2", "h4h3", "g2h3", "d1f1"];
    expect(solutionExplanation(fen, "h5d1", line)).toContain("Qd1+ : ensuite h3+, sacrifice qui attire le roi adverse en h3, où Qf1+ le met en échec");
  });
  it("un échange suivi d'un échec n'est pas un sacrifice", () => {
    expect(solutionExplanation("2Rr4/3Pk1p1/5p2/pBR5/P3Pp1p/5n1K/3r4/8 w - - 4 39", "c8d8", ["c8d8", "e7d8", "c5c8"]) ?? "").not.toContain("sacrifice");
  });
  it("l'échange attire le roi sur une case où l'échec est une fourchette", () => {
    const fen = "8/1p3p1p/p2p4/2pP2k1/2P1nN2/1P2rR1P/P5K1/5B2 b - - 8 40";
    const line = ["e3f3", "g2f3", "e4d2"];
    expect(solutionThemes(fen, "e3f3", line)).toContain("attraction");
    expect(solutionExplanation(fen, "e3f3", line)).toContain("la reprise attire le roi adverse en f3, où Nd2+ le frappe ensuite");
  });

  it("sur une ligne du moteur, pas d'attraction quand la prise gagnait déjà et que l'échec suivant ne prend qu'un pion", () => {
    const line = ["c6b5", "d3d2", "b5e2", "d2e2", "e7e5", "e2f2", "e5e4", "d4e4", "d5e4"];
    expect(solutionThemes("8/1p2rpk1/p1b3p1/P2pP1Pp/1P1R3P/3K4/4R3/8 b - - 5 41", "c6b5", line)).not.toContain("attraction");
  });

  it("l'échange attire le roi sur la case d'une fourchette de cavalier", () => {
    const line = ["a8a1", "b2a1", "b4c2", "a1b2", "c2d4"];
    const fen = "r1br4/3pk2p/1ppN2p1/4Pp2/1nPR1P2/1P4P1/1K4BP/R7 b - - 4 31";
    expect(solutionThemes(fen, "a8a1", line)).toContain("attraction");
    expect(solutionExplanation(fen, "a8a1", line)).toContain("la reprise attire le roi adverse en a1, où Nc2+ le frappe ensuite");
  });
  it("le sacrifice de tour attire le roi en h8, où l'échec de la dame mène au mat", () => {
    const line = ["h1h8", "g8h8", "d1h5", "h8g8", "h5h7"];
    expect(solutionThemes("r1b2rk1/pp1p2p1/2n1pqP1/8/8/2P5/P1P2PP1/R1BQK2R w KQ - 1 16", "h1h8", line)).toContain("attraction");
  });
  it("pas d'attraction quand le coup suivant gagne une autre pièce que celle qui a repris", () => {
    const line = ["a8a3", "a1a3", "e7b4"];
    expect(solutionThemes("rn2k2r/4qppp/4pn2/1b1p4/1N1P4/BP4P1/4PPBP/R2Q1RK1 b kq - 0 17", "a8a3", line)).not.toContain("attraction");
  });
});

describe("solutionExplanation : élimination du défenseur selon la règle de Lichess", () => {
  it("voit la prise du défenseur qui laisse une pièce sans garde au coup suivant", () => {
    const fen = "r7/4kpp1/p4q2/1p1ppP2/8/1Br1n2P/P5P1/3QRRK1 w - - 4 29";
    const line = ["e1e3", "c3e3", "d1d5", "a8d8", "d5c5"];
    expect(solutionThemes(fen, "e1e3", line)).toContain("removal");
    expect(solutionExplanation(fen, "e1e3", line)).toContain("élimination du défenseur : la prise en e3 laisse son pion d5 sans garde");
  });
  it("ne redit pas le coup plus loin dans la ligne qu'une attraction vient de nommer", () => {
    const fen = "rn5r/ppp3k1/3p1p1p/6b1/4PBQ1/3P4/1qPK2PR/7R w - - 0 23";
    const line = ["f4g5", "f6g5", "h2h6", "h8h6", "g4g5"];
    expect(solutionThemes(fen, "f4g5", line)).toContain("removal");
    const text = solutionExplanation(fen, "f4g5", line);
    expect(text).toContain("; élimination du défenseur : la prise en h6 laisse son pion g5 sans garde");
    expect(text.split("Rxh6")).toHaveLength(2);
  });
});

describe("solutionExplanation : fourchette selon la règle de Lichess", () => {
  it("la voit et la dit plus loin dans la ligne, avec le coup qui la donne", () => {
    const fen = "2kr1b1r/pbpp2p1/1p2pq2/4P2p/3P2nP/2PB2PK/PP6/RNBQ1R2 b - - 0 15";
    const line = ["f6f2", "f1f2", "g4f2", "h3h2", "f2d1"];
    expect(solutionThemes(fen, "f6f2", line)).toContain("fork");
    expect(solutionExplanation(fen, "f6f2", line)).toContain("ensuite Nxf2+, fourchette du cavalier, qui attaque son roi et sa dame d1");
  });
  it("la dit avec l'attraction qui amène une des deux pièces", () => {
    const fen = "6r1/6P1/1p2Pk2/p1pr1N1p/P4K1P/2P1R3/8/8 w - - 1 43";
    const line = ["f5h6", "g8g7", "e6e7", "g7e7", "h6g8", "f6f7", "g8e7"];
    expect(solutionThemes(fen, "f5h6", line)).toContain("fork");
    expect(solutionExplanation(fen, "f5h6", line)).toContain("où Ng8+ la frappe ensuite, en fourchette avec son roi");
  });
  it("n'appelle pas fourchette l'échec à la dame qui propose l'échange", () => {
    const fen = "8/8/8/Q1p3K1/8/6P1/8/3qk3 b - - 7 65";
    const line = ["d1d2", "a5d2", "e1d2", "g3g4", "c5c4"];
    expect(solutionThemes(fen, "d1d2", line)).not.toContain("fork");
    expect(solutionExplanation(fen, "d1d2", line)).not.toContain("fourchette");
  });
});

describe("solutionExplanation : double échec selon la règle de Lichess", () => {
  it("le voit et le dit plus loin dans la ligne", () => {
    const fen = "rn1q1b1r/3p1k1p/p3b1p1/1pp5/5Pn1/2N1B1N1/PPP3PP/R2Q1RK1 w - - 0 13";
    const line = ["f4f5", "d8h4", "f5e6"];
    expect(solutionThemes(fen, "f4f5", line)).toContain("double-check");
    expect(solutionExplanation(fen, "f4f5", line)).toContain("ensuite fxe6+, double échec : seul le roi peut bouger");
  });
  it("le dit avec la fourchette qu'il rend imparable", () => {
    const fen = "4k3/8/8/1q6/4N3/8/8/K3R3 w - - 0 1";
    const text = solutionExplanation(fen, "e4d6", ["e4d6", "e8d7", "d6b5"]);
    expect(text).toContain("fourchette du cavalier, qui attaque son roi et sa dame b5, avec double échec");
    expect(text).not.toContain("seul le roi peut bouger");
  });
  it("nomme le mat étouffé qui finit la ligne", () => {
    expect(solutionExplanation("5rk1/5Npp/8/8/2Q5/8/8/6K1 w - - 0 1", "f7h6", ["f7h6", "g8h8", "c4g8", "f8g8", "h6f7"])).toBe("Nh6+ force le mat en 3 (mat étouffé).");
  });
});

describe("solutionExplanation : mat du couloir", () => {
  it("le voit au bout d'un mat en 4, sans parler de coup intermédiaire", () => {
    const fen = "5rk1/p5pp/2p2q2/Q1p5/2P1R3/1B6/PP1r1PPP/R2N2K1 b - - 1 26";
    const line = ["d2d1", "a1d1", "f6f2", "g1h1", "f2f1", "d1f1", "f8f1"];
    const themes = solutionThemes(fen, "d2d1", line);
    expect(themes).toContain("back-rank");
    expect(themes).not.toContain("intermezzo");
    expect(solutionExplanation(fen, "d2d1", line)).toBe("Rxd1+ force le mat en 4 (mat du couloir).");
  });
  it("nomme le mat du couloir donné en un coup", () => {
    expect(solutionExplanation("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a8")).toBe("Ra8 : mat du couloir, le roi est enfermé derrière ses propres pièces.");
  });
  it("ne compte pas une menace que la reprise annule", () => {
    const fen = "6k1/4r3/1p3p1B/pN3P2/P1P1b3/1p1q2Q1/6PP/4R2K b - - 3 36";
    const line = ["d3g3", "h2g3", "e4g2", "h1g2", "e7e1"];
    expect(solutionThemes(fen, "d3g3", line)).not.toContain("back-rank");
    expect(solutionExplanation(fen, "d3g3", line)).not.toContain("couloir");
  });
});

describe("solutionExplanation : enfilade selon la règle de Lichess", () => {
  it("voit plus loin dans la ligne l'échec qui aligne le roi devant la dame", () => {
    const fen = "8/6p1/2R4p/p7/1p1q3P/1P3BP1/5PK1/4k3 w - - 15 46";
    const line = ["c6c1", "e1d2", "c1d1", "d2c3", "d1d4"];
    expect(solutionThemes(fen, "c6c1", line)).toContain("skewer");
    expect(solutionExplanation(fen, "c6c1", line)).toContain("ensuite Rd1+, enfilade : son roi d2 doit s’écarter et laisser sa dame d4 attaquée");
  });
  it("dit l'enfilade avec la menace du premier coup sur la pièce de devant", () => {
    const fen = "r7/2q1rpk1/p1pb1pp1/8/4P3/1P2QN1P/P4PP1/2R1R1K1 b - - 5 25";
    const line = ["d6f4", "e3e2", "f4c1"];
    expect(solutionThemes(fen, "d6f4", line)).toContain("skewer");
    expect(solutionExplanation(fen, "d6f4", line)).toContain("Bf4 : menace sa dame e3, qui doit prendre ou s’écarter et laisser sa tour c1 attaquée (enfilade)");
  });
  it("ne prend pas pour un coup intermédiaire la prise que l'enfilade gagne", () => {
    const fen = "2r5/5k2/2PK1p2/3N2pp/7P/5bP1/8/2R5 b - - 0 54";
    const line = ["c8d8", "d6c7", "d8d5"];
    const text = solutionExplanation(fen, "c8d8", line);
    expect(text).toContain("Rd8+ : son roi d6 doit s’écarter et laisser son cavalier d5 attaqué (enfilade)");
    expect(text).not.toContain("coup intermédiaire");
  });
});

describe("solutionExplanation : déviation selon la règle de Lichess", () => {
  it("voit plus loin dans la ligne le roi chassé de la case qu'il gardait", () => {
    const fen = "8/6p1/5p2/7k/6RP/4PK2/3r1P2/8 b - - 1 44";
    const line = ["d2f2", "f3g3", "f2g2", "g3g2", "h5g4"];
    expect(solutionThemes(fen, "d2f2", line)).toContain("deflection");
    expect(solutionExplanation(fen, "d2f2", line)).toContain("ensuite Rg2+, déviation : son roi g3 ne peut pas prendre en g2 sans lâcher sa tour g4");
  });
  it("dit dans l'attraction l'échec qui chasse le roi attiré", () => {
    const fen = "1n1k3r/1Q3ppp/2pb4/8/3Pq3/2P2N1b/P4PPP/1R3R1K b - - 3 22";
    const line = ["h3g2", "h1g2", "e4g4", "g2h1", "g4f3"];
    expect(solutionThemes(fen, "h3g2", line)).toContain("deflection");
    expect(solutionExplanation(fen, "h3g2", line)).toContain("où Qg4+ le met en échec et lui fait lâcher son cavalier f3");
  });
});

describe("solutionExplanation : attraction selon la règle de Lichess", () => {
  it("voit l'échange qui attire le roi sur la case où l'échec suivant le frappe", () => {
    const fen = "2Rr4/3Pk1p1/5p2/pBR5/P3Pp1p/5n1K/3r4/8 w - - 4 39";
    const line = ["c8d8", "e7d8", "c5c8"];
    expect(solutionThemes(fen, "c8d8", line)).toContain("attraction");
    expect(solutionExplanation(fen, "c8d8", line)).toContain("la reprise attire le roi adverse en d8, où Rc8+ le met en échec");
  });
  it("voit l'échange qui attire une tour sur une case où elle sera prise", () => {
    const fen = "1r2r1k1/1p2qppp/8/8/1Q1Nn3/4P2P/5PP1/1R3RK1 w - - 3 24";
    const line = ["b4e7", "e8e7", "d4c6", "b8e8", "c6e7"];
    expect(solutionThemes(fen, "b4e7", line)).toContain("attraction");
    expect(solutionExplanation(fen, "b4e7", line)).toContain("la reprise attire la tour adverse en e7, où Nc6 la frappe ensuite");
  });
});

describe("solutionThemes : clouage né dans la suite de la ligne", () => {
  const fen = "r2qk1nr/ppp2ppp/3p4/3Pn3/8/2N1P3/PPP3PP/R2QK1NR b KQkq - 0 8";
  it("Dh4+ n'est pas un clouage : g3 n'est pas forcé, Db4 ne clouerait le cavalier c3 qu'ensuite", () => {
    expect(solutionThemes(fen, "d8h4", ["d8h4", "g2g3", "h4b4"])).not.toContain("pin");
  });
  it("ne compte pas la pièce qui s'interpose devant l'échec et que l'on prend : le clouage n'y est pour rien", () => {
    expect(solutionThemes("2kr4/Q7/1p2r3/1P3p1p/3q4/3p4/3K2nP/R7 w - - 0 34", "a1c1", ["a1c1", "d4c5", "c1c5"])).not.toContain("pin");
    expect(solutionThemes("2rr2k1/1p3pp1/p4q1p/8/1P2P3/P2B4/6Q1/R4R1K b - - 2 31", "f6h4", ["f6h4", "g2h2", "h4h2", "h1h2"])).not.toContain("pin");
  });
  it("voit le cavalier qui saute sur une case gardée par une pièce clouée", () => {
    expect(solutionThemes("8/6pk/6p1/Pp3n2/1B4R1/6P1/2r2PKP/8 b - - 2 32", "f5e3", ["f5e3", "g2f3", "e3g4"])).toContain("pin");
  });
  it("nomme la pièce clouée contre son roi qui ne peut plus s'échapper au bout de la ligne", () => {
    const fen = "8/1b3p2/4p2k/1N4p1/3P3p/3qPP1P/4QKP1/8 b - - 8 39";
    const line = ["d3e2", "f2e2", "b7a6"];
    expect(solutionThemes(fen, "d3e2", line)).toContain("pin");
    expect(solutionExplanation(fen, "d3e2", line)).toContain("après Ba6, son cavalier b5 est cloué contre son roi");
  });
  it("dit ce que la pièce clouée ne peut pas prendre, quand ce pion joue ensuite", () => {
    const line = ["f4g5", "f7f6", "e5f6"];
    expect(solutionExplanation("7r/2Rnkppp/4p3/3bP3/3N1B2/8/rP4PP/5R1K w - - 2 22", "f4g5", line)).toContain("son cavalier d7, cloué contre son roi, ne peut pas prendre ton pion e5");
  });
  it("ajoute le clouage à la menace sur la pièce clouée, sans le répéter", () => {
    const text = solutionExplanation("8/8/4k3/1r6/4p2P/3p1PP1/8/3R1K2 b - - 0 46", "b5f5", ["b5f5", "f1g2", "f5f3"]);
    expect(text).toContain("menace son pion f3, cloué contre son roi");
    expect(text?.match(/cloué/g)).toHaveLength(1);
  });
});

describe("solutionThemes : élimination du défenseur plus loin dans la ligne", () => {
  it("voit la tour qui prend le cavalier gardant la dame, après l'échec", () => {
    expect(solutionThemes("7r/1p4R1/r2nk3/p1q1pp1p/8/7Q/PPP3PP/3R3K w - - 0 32", "h3b3", ["h3b3", "c5c4", "d1d6", "e6d6", "b3c4"])).toContain("removal");
  });
});

describe("solutionThemes : pièce piégée dans la ligne", () => {
  it("voit la dame attaquée qui n'a plus de case sûre et tombe ensuite", () => {
    expect(solutionThemes("1k1r3r/ppp3pp/1n1bRp2/8/1PPq4/P2B3Q/3B2PP/1K3R2 w - - 3 22", "e6e4", ["e6e4", "d4e4", "d3e4"])).toContain("trapped");
  });
});

describe("attaque à la découverte selon la règle de Lichess", () => {
  it("nomme la pièce dont la ligne s'ouvre et celle qu'elle vise", () => {
    const [fen, line] = ["3r2k1/1p3ppp/p7/2rB4/P4P2/8/1PP3PP/3R2K1 w - - 1 22", ["d5f7", "g8f7", "d1d8"]];
    expect(solutionThemes(fen, line[0], line)).toContain("discovered");
    expect(solutionExplanation(fen, line[0], line)).toContain("attaque à la découverte de ta tour d1 sur la sienne en d8");
  });

  it("voit l'échec à la découverte joué plus loin dans la ligne", () => {
    const [fen, line] = ["3r2k1/R4ppp/5P2/4p3/2B4P/1Pb5/P1n3P1/7K w - - 0 36", ["a7f7", "d8d1", "h1h2", "g7f6", "f7d7", "g8f8", "d7d1"]];
    expect(solutionThemes(fen, line[0], line)).toContain("discovered");
    expect(solutionExplanation(fen, line[0], line)).toContain("ensuite Rd7+, échec à la découverte");
  });

  it("ne promet rien quand la pièce visée peut se défendre et que la ligne ne la prend pas", () => {
    const [fen, line] = ["3r2k1/1p3ppp/p7/2rB4/P4P2/8/1PP3PP/3R2K1 w - - 1 22", ["d5f7", "g8f8", "f7b3"]];
    expect(solutionThemes(fen, line[0], line)).not.toContain("discovered");
  });
});

describe("solutionThemes : longue ligne du moteur", () => {
  it("ignore un motif qui n'arrive que loin après le premier coup", () => {
    const [fen, tail] = ["3r2k1/1p3ppp/p7/2rB4/P4P2/8/1PP3PP/3R2K1 w - - 1 22", ["d5f7", "g8f7", "d1d8"]];
    const quiet = ["g1h1", "g8h8", "h1g1", "h8g8", "g1h1", "g8h8", "h1g1", "h8g8"];
    expect(solutionThemes(fen, quiet[0], [...quiet, ...tail])).toEqual([]);
  });
});

describe("clouage selon la règle de Lichess", () => {
  it("dit avec la fourchette que le pion cloué ne peut pas prendre le cavalier", () => {
    const [fen, line] = ["2r1r1k1/p3p3/2n3p1/3R4/6P1/2PB1P2/P1K5/7R b - - 2 28", ["c6b4", "c2d2", "b4d5"]];
    expect(solutionThemes(fen, line[0], line)).toContain("pin");
    expect(solutionExplanation(fen, line[0], line)).toMatch(/fourchette du cavalier.*\(son pion c3, cloué, ne peut pas le prendre\)/);
  });

  it("voit la pièce clouée qui ne peut pas prendre, même sans gain dans la ligne", () => {
    const [fen, line] = ["5r1k/p2n2p1/4Q3/1q6/1B1P4/PKP5/5r1P/3R3R b - - 2 28", ["d7b6", "e6h3", "h8g8"]];
    expect(solutionThemes(fen, line[0], line)).toContain("pin");
    expect(solutionExplanation(fen, line[0], line)).toContain("son fou b4, cloué contre son roi, ne peut pas prendre ta tour f8");
  });

  it("sur une longue ligne du moteur, ne garde le clouage que s'il rapporte", () => {
    const [fen, line] = ["5r1k/p2n2p1/4Q3/1q6/1B1P4/PKP5/5r1P/3R3R b - - 2 28", ["d7b6", "e6h3", "h8g8"]];
    const long = [...line, "d1c1", "a7a6", "c1d1", "a6a5", "d1c1"];
    expect(solutionThemes(fen, line[0], long)).not.toContain("pin");
  });
});

describe("attraction selon la règle de Lichess", () => {
  it("compte le roi attiré par la reprise d'une pièce déjà gagnée", () => {
    const [fen, line] = ["4r3/1p4rk/pqb1pB1p/2p1P3/8/2PPQ3/P1P3PP/5RK1 w - - 2 23", ["f6g7", "h7g7", "e3g3", "g7h8", "g3g6"]];
    expect(solutionThemes(fen, line[0], line)).toContain("attraction");
    expect(solutionExplanation(fen, line[0], line)).toContain("la reprise attire le roi adverse en g7, où Qg3+ le met en échec");
  });

  it("n'appelle pas attraction la pièce mineure éloignée de ce qu'elle gardait", () => {
    const [fen, line] = ["r3r1k1/ppQP1p1p/6p1/8/5P2/2N2R2/PPqb2PP/3R3K b - - 0 27", ["c2d1", "c3d1", "e8e1", "f3f1", "e1f1"]];
    expect(solutionThemes(fen, line[0], line)).not.toContain("attraction");
    expect(solutionExplanation(fen, line[0], line)).not.toContain("attire");
  });
});

describe("promotion plus loin dans la ligne", () => {
  it("dit que le pion se promeut, et quand", () => {
    const soon = ["5R2/p4P2/3k3r/b1nb4/P1P5/7P/6P1/7K w - - 0 41", ["f8d8", "a5d8", "f7f8q"]] as [string, string[]];
    expect(solutionExplanation(soon[0], soon[1][0], soon[1])).toContain("ensuite f8=Q+, promotion du pion");
    const later = ["8/8/8/R4pk1/4p3/3n3K/6P1/8 b - - 1 48", ["e4e3", "a5a3", "e3e2", "a3d3", "e2e1q"]] as [string, string[]];
    expect(solutionExplanation(later[0], later[1][0], later[1])).toBe("e3 : 2 coups plus tard, e1=Q, promotion du pion.");
  });
});

describe("pièce piégée selon la règle de Lichess", () => {
  it("dit que la dame menacée n'a plus de case sûre", () => {
    const [fen, line] = ["4k3/6p1/2qp3p/Q2p2p1/2rP4/P1P2N1P/1P3PP1/6K1 b - - 0 26", ["c4a4", "a5b4", "a4b4"]];
    expect(solutionExplanation(fen, line[0], line)).toContain("Ra4 : menace sa dame a5, piégée : elle n’a plus de case sûre");
  });

  it("nomme le coup qui piège la pièce plus loin dans la ligne", () => {
    const [fen, line] = ["1r5r/Q2n1kp1/2pq1pp1/3p4/3P4/4PN1P/PP3PP1/R4RK1 b - - 0 17", ["b8a8", "a7b7", "h8b8", "b7a8", "b8a8"]];
    expect(solutionThemes(fen, line[0], line)).toContain("trapped");
    expect(solutionExplanation(fen, line[0], line)).toContain("ensuite Rhb8, sa dame b7 est piégée");
  });

  it("voit la dame piégée par le dernier coup de la ligne", () => {
    const [fen, line] = ["r1b2rk1/1pp1nppp/p1np4/2b5/3NqP2/2P1B3/PPN1B1PP/R2Q1RK1 w - - 0 12", ["e2d3", "e4d5", "c3c4"]];
    expect(solutionThemes(fen, line[0], line)).toContain("trapped");
    expect(solutionExplanation(fen, line[0], line)).toContain("ensuite c4, sa dame d5 est piégée");
  });
});

describe("échec paré par un coup calme", () => {
  it("dit d'abord que le coup pare l'échec, puis ce qu'il menace", () => {
    expect(solutionExplanation("3R4/Pp3kpp/4p3/8/8/4Br2/P4P1P/1q3K1R w - - 1 24", "f1g2", ["f1g2", "b1g6", "g2f3"])).toMatch(/^Kg2 pour parer l’échec : menace sa tour f3/);
  });
});

describe("roi exposé", () => {
  it("dit que les échecs s'enchaînent quand rien d'autre n'explique le coup", () => {
    const [fen, line] = ["7k/p4Qb1/1p6/7p/6q1/3r4/P4PP1/4R1K1 w - - 0 33", ["e1e8", "h8h7", "f7g8", "h7g6", "e8e6", "g4e6", "g8e6"]];
    expect(solutionExplanation(fen, line[0], line)).toContain("Re8+ : son roi exposé n’a plus de pion pour s’abriter, et les échecs s’enchaînent");
  });
});
