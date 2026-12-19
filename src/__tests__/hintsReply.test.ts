import { describe, it, expect } from "vitest";
import { evenTrade, lineReplyExplanation, motifHint, replyExplanation, threatHint, solutionExplanation, lineWalkthrough, missedThemeText, replyPlan } from "../lib/hints";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("replyExplanation", () => {
  it("décrit la capture adverse", () => {
    const text = replyExplanation("4k3/8/8/8/8/2n5/8/3QK3 b - - 0 1", "c3d1");
    expect(text).toContain("Nxd1");
    expect(text).toContain("capturer une dame");
  });

  it("signale une fourchette de pion sur deux pièces", () => {
    // e5, protected by d4, attacks the f6 knight and the d6 bishop; both are worth more than a pawn.
    const text = replyExplanation("4k3/8/3b1n2/8/3PP3/8/8/4K3 w - - 0 1", "e4e5");
    expect(text).toContain("fourchette du pion");
    expect(text).toContain("ton cavalier f6");
    expect(text).toContain("ton fou d6");
  });

  it("signale un clouage contre le roi", () => {
    // Rb1 pins the b5 knight against the b8 king.
    const text = replyExplanation("1k6/8/8/1n6/8/8/8/R3K3 w - - 0 1", "a1b1");
    expect(text).toContain("est cloué contre ton roi");
    expect(text).toContain("ton cavalier b5");
  });

  it("signale une enfilade", () => {
    // Rb1, protected by the e4 bishop, attacks the b5 queen; behind it, the b8 rook is targeted.
    const text = replyExplanation("1r5k/8/8/1q6/4B3/8/8/R3K3 w - - 0 1", "a1b1");
    expect(text).toContain("ta dame b5 doit prendre ou s’écarter et laisser ta tour b8 attaquée (enfilade)");
  });

  it("ne propose de prendre que si la pièce visée peut le faire", () => {
    // Rb1, protected by the e4 bishop, checks the b5 king: it cannot take it.
    expect(replyExplanation("1r6/8/8/1k6/4B3/8/8/R3K3 w - - 0 1", "a1b1")).toContain("ton roi b5 doit s’écarter et laisser ta tour b8 attaquée");
  });

  it("ne demande pas à une pièce de s'écarter quand son roi est en échec", () => {
    // Qa4+: Black must parry the check, the b4 bishop cannot move as it pleases.
    const text = solutionExplanation("rnbqk2r/ppp1nppp/8/3P4/1bp5/2N5/PP3PPP/R1BQKBNR w KQkq - 0 7", "d1a4");
    expect(text).toContain("son fou b4");
    expect(text).not.toContain("s’écarter");
  });

  it("nomme la seule pièce qui menaçait", () => {
    const text = solutionExplanation("rr4k1/NQ1P1p2/3q3p/6p1/8/1P6/P5P1/7K w - - 0 1", "b7c6");
    expect(text).toContain("met ta dame à l'abri de sa tour");
    expect(text).toContain("menace sa dame d6");
  });

  it("ne nomme pas deux fois la pièce qui menaçait puis se fait menacer (“… à l'abri de son fou et le menace”)", () => {
    const text = solutionExplanation("rnbqkbnr/pppp1ppp/8/6B1/8/8/PPPPPPPP/RN1QKBNR b KQkq - 0 1", "f7f6");
    expect(text).toContain("met ta dame d8 à l'abri de son fou et le menace");
    expect(text).not.toContain("menace son fou g5");
  });

  it("signale un échec à la découverte", () => {
    // The e4 knight steps aside and discovers the e1 rook's check on the e8 king.
    expect(replyExplanation("4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1", "e4c5")).toContain("échec à la découverte");
  });

  it("décrit un mat", () => {
    expect(replyExplanation("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "a1a8")).toContain("échec et mat");
  });

  it("renvoie null pour une réponse impossible", () => {
    expect(replyExplanation(START, "e7e5")).toBeNull();
    expect(replyExplanation(START, "xx")).toBeNull();
  });

  it("signale le gain qui n'arrive qu'au troisième coup de la ligne (pièce restée en prise)", () => {
    const text = replyExplanation("4k3/6p1/5n2/1b4B1/8/8/8/1R2K3 w - - 0 1", "g5f6", ["g5f6", "g7f6", "b1b5"]);
    expect(text).not.toContain("fourchette");
    expect(text).toContain("puis la tour prend ton fou b5");
  });

  it("ne dit pas “puis le fou prend ta dame” quand le joueur peut d'abord prendre ce fou", () => {
    // After Bxf6 (pv[0]), the e7 queen could take the f6 bishop (not forced that the bishop take the queen).
    const text = replyExplanation("4k3/4q1p1/5n2/6B1/8/8/8/4K3 w - - 0 1", "g5f6", ["g5f6", "e8d8", "f6e7"]);
    expect(text ?? "").not.toContain("puis le fou prend ta dame");
  });

  it("ne dit pas qu'une pièce reste en prise quand le troisième coup ne fait que reprendre un échange égal", () => {
    // After Qc5-b6, your d4 knight takes the c6 knight (pv[1]) and the b7 pawn recaptures at once (pv[2]): a simple
    // knight-for-knight exchange, not a piece that “reste en prise”.
    const text = replyExplanation("r1b2rk1/pp3ppp/2n1p3/1Nq5/2PNn3/4P3/PP2QPPP/2R2RK1 b - - 0 1", "c5b6", ["c5b6", "d4c6", "b7c6"]);
    expect(text).not.toContain("prend ton cavalier c6");
  });

  it("threatHint signale un pion attaqué deux fois et défendu une seule fois", () => {
    const text = threatHint("rnb1k2r/ppp1nppp/8/3P4/4q3/1P6/P3NPPP/R1BQ1RK1 w kq - 0 1");
    expect(text).toContain("pion d5");
    expect(text).not.toContain("cavalier e2");
  });

  it("dit le clouage sans redire le compte des défenseurs", () => {
    // Nc3 is pinned by the b4 bishop against its king: only the d1 queen can recapture on d5.
    const text = replyExplanation("rnbqk2r/ppp1nppp/8/3P4/1bp5/2N2N2/PP3PPP/R1BQKB1R b KQkq - 0 1", "e7d5");
    expect(text).not.toContain("attaquants");
    expect(text).toContain("cloué");
    expect(text).toContain("ne peut pas reprendre sans être perdue");
  });

  it("n'annonce pas de fourchette quand la pièce qui fourche peut être prise par un pion", () => {
    // Bxf6 attacks the queen and the rook, but gxf6 recaptures and settles everything.
    const text = replyExplanation("4k3/4q1p1/5n2/6B1/7r/8/8/6K1 w - - 0 1", "g5f6");
    expect(text).toBeTruthy();
    expect(text).not.toContain("fourchette");
  });

  it("ne parle pas de clouage quand la pièce qui capture est le cloueur : elle quitte la ligne", () => {
    // Qxf3: the g4 queen pinned g2, but by capturing it leaves the g file, so gxf3 recaptures.
    const text = replyExplanation("4k3/8/8/8/6q1/5Q2/6P1/6K1 b - - 0 1", "g4f3");
    expect(text).not.toMatch(/cloué/);
    expect(text).not.toMatch(/aucun défenseur/);
  });

  it("ne dit pas qu'une pièce reste en prise quand seule la pièce reprenable qui vient de capturer l'attaque", () => {
    // Qxf3 attacks the d1 rook, but gxf3 recaptures the queen: the rook is not in danger.
    const text = replyExplanation("4k3/8/8/8/6q1/5Q2/6P1/3R2K1 b - - 0 1", "g4f3");
    expect(text).not.toMatch(/en prise/);
  });

  it("sans menace précise ni gain de matériel dans la ligne, le constat reste honnête", () => {
    // Queen exchange: nothing remains en prise and the line wins nothing notable.
    const text = replyExplanation("4k3/8/8/8/6q1/5Q2/6P1/3R2K1 b - - 0 1", "g4f3", ["g4f3", "g2f3", "e8e7"]);
    expect(text).toContain("aucune menace immédiate");
  });

  it("pas de bilan de matériel juste avant la reprise d'un échange", () => {
    const steps = lineWalkthrough("4k3/5p2/4b3/8/2B5/8/8/4K3 b - - 0 1", ["e8d8", "c4e6", "f7e6", "e1e2"], 0, { opponentFirst: true });
    expect(steps?.[1].san).toBe("Bxe6");
    expect(steps?.[1].tally).toEqual([]);
  });

  it("une ligne plus longue que ce qui est commenté ne dit pas “Fin de la ligne” à son dernier pas commenté", () => {
    const pv = Array.from({ length: 4 }, () => ["g1f3", "g8f6", "f3g1", "f6g8"]).flat();
    const steps = lineWalkthrough("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", pv, 0);
    expect(steps).toHaveLength(12);
    expect(steps?.at(-1)?.tally).toEqual(["Depuis le début de la ligne, le matériel ne change pas."]);
    expect(steps?.flatMap((step) => step.tally).join(" ")).not.toContain("Fin de la ligne");
  });

  it("une ligne qui finit sur un mat conclut sur le mat, pas sur le matériel", () => {
    const fen = "rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6";
    const steps = lineWalkthrough(fen, ["c4f7", "e8e7", "c3d5"], null, { opponentFirst: true });
    expect(steps?.at(-1)?.san).toBe("Nd5#");
    expect(steps?.at(-1)?.tally).toEqual(["Fin de la ligne : tu perds la partie."]);
    expect(steps?.map((step) => step.tally.join(" ")).join(" ")).not.toMatch(/Depuis le début|matériel/);
  });

  it("la conclusion d'une ligne quelconque ne parle pas de meilleure défense", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const pv = ["e2e3", "e8e7"];
    expect(lineWalkthrough(fen, pv, -150)?.at(-1)?.tally[0]).toContain("meilleure défense");
    expect(lineWalkthrough(fen, pv, -150, { anyLine: true })?.at(-1)?.tally[0]).not.toContain("meilleure défense");
  });

  it("dans une ligne qui n'est pas un coup refusé, une réponse sans menace ne juge pas la position moins bonne", () => {
    const text = lineReplyExplanation("4k3/8/8/8/6q1/5Q2/6P1/3R2K1 b - - 0 1", "g4f3", ["g4f3", "g2f3", "e8e7"]);
    expect(text).toContain("c'est sa meilleure réponse, sans menace immédiate");
    expect(text).not.toContain("moins bonne");
  });

  it("chiffre la différence avec le meilleur coup du moteur", () => {
    const text = replyExplanation("4k3/8/8/8/6q1/5Q2/6P1/3R2K1 b - - 0 1", "g4f3", ["g4f3", "g2f3", "e8e7"], {
      playedCp: -258,
      bestCp: -35,
    });
    expect(text).toMatch(/(?:Avec le meilleur coup, ta position pouvait être|Le meilleur coup donnait une position|Le meilleur coup laissait ta position) égale. (?:Ici|Là), elle devient moins bonne\./);
  });
});

describe("pion sur sa colonne", () => {
  it("n'est pas dit cloué quand il peut avancer", () => {
    const text = replyExplanation("4k3/3q4/8/8/8/8/5PPP/6K1 b - - 0 1", "d7g4") ?? "";
    expect(text).not.toContain("cloué");
  });
});

describe("réponse qui déjoue une fourchette", () => {
  it("nomme la fourchette empêchée", () => {
    const text = replyExplanation("r3k3/ppp1ppbp/6p1/1N2P3/6n1/8/PPPP1PPP/4K3 b - - 0 1", "g7e5", undefined, { playedCp: -55, bestCp: 62 }) ?? "";
    expect(text).toContain("déjoue Nxc7+");
  });

  it("appelle un mat un mat, pas une fourchette", () => {
    const text = replyExplanation("rnb1r1k1/ppp2ppp/8/q2P4/1B6/1P6/P4PPP/2RQR1K1 b - - 0 16", "a5b5") ?? "";
    expect(text).toContain("déjoue Rxe8#, qui aurait fait mat");
    expect(text).not.toContain("fourchette");
  });
});

describe("réponse à un échec ou plan sans enjeu", () => {
  it("dit que la réponse pare l'échec, sans plan imaginaire", () => {
    const text = replyExplanation("rnb1k2r/ppp1nppp/8/3P4/Q1P1q3/8/PP2NPPP/R1B1K2R b KQkq - 0 8", "c8d7", undefined, { playedCp: 81, bestCp: 145 }) ?? "";
    expect(text).toContain("Bd7, qui pare l’échec.");
    expect(text).not.toContain("déjoue");
  });

  it("ne signale pas une fourchette qui ne gagnerait qu'un pion", () => {
    // Qb5+ would attack the king and the b7 pawn: Bd7 prevents it, but there is nothing worth mentioning.
    const text = replyExplanation("rnb1k2r/pp3ppp/8/8/2Q5/8/PP3PPP/4K3 b - - 0 1", "c8d7", undefined, { playedCp: 81, bestCp: 145 }) ?? "";
    expect(text).not.toContain("déjoue");
  });
});

describe("réponse qui déjoue une fourchette : détails", () => {
  const fen = "r3k3/ppp1ppbp/6p1/1N2P3/6n1/8/PPPP1PPP/4K3 b - - 0 1";
  it("parle de ses pièces et non des tiennes", () => {
    const text = replyExplanation(fen, "g7e5", undefined, { playedCp: -55, bestCp: 62 }) ?? "";
    expect(text).toContain("qui aurait fait une fourchette");
    expect(text).not.toContain("ton roi");
  });
});

describe("défenseur à rayons X", () => {
  it("ne dit pas “pas protégé” quand la dame qui capture démasque la reprise de la tour", () => {
    // Qxh3: the c3 queen was masking the a3 rook, which then recaptures on h3.
    const text = replyExplanation("r2kr3/1p6/2np2p1/1P1Pp1Pp/P1p2pb1/R1q4N/2P1PPnP/1KB1NR2 b - - 1 28", "c3h3", undefined, { playedCp: -150, bestCp: 40 }) ?? "";
    expect(text).not.toContain("pas protégé");
  });
});

describe("phrases triées sur de vraies parties", () => {
  it("la réponse sans menace laisse le score parler", () => {
    const text = replyExplanation("4k3/8/8/8/6q1/5Q2/6P1/3R2K1 b - - 0 1", "e8e7", ["e8e7"], { playedCp: 10, bestCp: 80 });
    expect(text).not.toContain("aucune menace");
  });
  it("l'échec se lit avec la capture", () => {
    const text = replyExplanation("4k3/8/8/7n/8/8/8/4K2Q w - - 0 1", "h1h5", ["h1h5"], { playedCp: 0, bestCp: 80 });
    expect(text).toMatch(/Qxh5\+ : le cavalier tombe\. /);
  });
  it("une prise n'est pas présentée comme sans gain", () => {
    expect(solutionExplanation("rn2kb1r/pp1q1pp1/2p1bn1p/3p2N1/3P4/2N5/PPP1BPPP/R1BQ1RK1 w kq - 0 10", "g5e6")).not.toMatch(/rien de spectaculaire|coup d’éclat|paie pas de mine|rien de brillant/);
  });
  it("une pièce défendue n'a pas à s'écarter devant une pièce de même valeur", () => {
    expect(replyExplanation("r2qk2r/ppp1b1pp/2n5/3n2B1/2B5/8/PPP2PPP/R2Q1RK1 w kq - 0 12", "c4d5")).not.toContain("s’écarter");
  });
  it("le fou repris par le roi ne fait aucune fourchette", () => {
    expect(replyExplanation("rnbqkbnr/2pp1ppp/p7/1p2p3/4P3/1B3N2/PPPP1PPP/RNBQK2R b KQkq - 1 4", "g8h6")).not.toContain("déjoue");
  });
  it("un pion qui attaque un fou et un pion n'est pas un plan à déjouer", () => {
    expect(replyExplanation("r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", "b1c3")).not.toContain("déjoue");
  });
  it("la dame reprise par la dame ne fait aucune fourchette", () => {
    expect(replyExplanation("rnbqkb1r/pp2nppp/2p1p3/4P3/3P4/8/PPP3PP/RNBQKBNR w KQkq - 1 6", "g1f3")).not.toContain("déjoue");
  });
});

describe("réponse qui échange une pièce défendue", () => {
  const fen = "r4rk1/p4p2/3P3p/1N4p1/8/1P3QP1/P4qP1/3R3K b - - 0 1";
  it("dit la reprise et pourquoi l'échange reste mauvais quand on a du retard", () => {
    const text = replyExplanation(fen, "f2f3", ["f2f3", "g2f3"], { playedCp: -115, bestCp: 78 });
    expect(text).toContain("Tu reprends gxf3, mais avec un point de retard, chaque échange l’arrange.");
  });
  it("sans retard, renvoie l'écart au meilleur coup", () => {
    const text = replyExplanation("6k1/5ppp/8/8/8/5Q2/P4qPP/6K1 b - - 0 1", "f2f3", ["f2f3", "g2f3"], { playedCp: 0, bestCp: 80 });
    expect(text).toContain("simple échange. Le meilleur coup obtenait plus.");
  });
  it("ne parle pas d'échange si la reprise n'est pas égale", () => {
    expect(evenTrade("6k1/5ppp/8/8/8/5N2/5qPP/6K1 b - - 0 1", ["f2f3", "g2f3"])).toBeNull();
    expect(evenTrade(fen, ["f2f3", "a2a3"])).toBeNull();
  });
});

describe("but d'un coup calme", () => {
  it("nomme l'échec paré", () => {
    expect(solutionExplanation("r2qk2r/ppp3pp/2n5/3B2b1/8/8/PPP2PPP/R2QR1K1 b kq - 1 13", "e8f8", undefined, true)).toBe("Kf8 : pare l'échec.");
  });
  it("nomme la pièce attaquée que le coup protège", () => {
    expect(solutionExplanation("r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R b KQkq - 5 4", "d7d6", undefined, true)).toBe("d6 : protège le pion e5.");
  });
  it("reconnaît la poussée d'un pion passé", () => {
    expect(solutionExplanation("6k1/8/8/8/P7/8/8/6K1 w - - 0 1", "a4a5", undefined, true)).toBe("a5 : pousse le pion passé.");
  });
  it("chiffre les cases retirées à une pièce adverse", () => {
    expect(solutionExplanation("k6b/5p2/8/5P2/8/8/8/6K1 w - - 0 1", "f5f6", undefined, true)).toBe("f6 : prive le fou adverse h8 de 5 cases.");
  });
  it("chiffre les cases gagnées par la pièce jouée", () => {
    expect(solutionExplanation("7k/8/8/8/8/8/N7/6K1 w - - 0 1", "a2c3", undefined, true)).toBe("Nc3 : améliore le cavalier, qui gagne 5 cases.");
  });
  it("une promotion n'est pas sans gain", () => {
    expect(solutionExplanation("8/5RP1/8/3p4/kp6/8/P1PK4/8 w - - 0 41", "g7g8q")).not.toMatch(/rien de spectaculaire|coup d’éclat|paie pas de mine|rien de brillant/);
  });
});

describe("replyPlan", () => {
  const fen = "r4rk1/pQ3p2/3P3p/1N4p1/3R2q1/1P6/P5P1/6K1 b - - 0 1";

  it("suit un échec jusqu'à l'attaque qu'il prépare", () => {
    const pv = ["c3d3","h7g8","c1c8","g8f7","d3d7"];
    expect(replyPlan("8/6pk/7p/8/p5P1/2Q5/P7/2R3K1 w - - 0 38", pv)).toBe("Il prépare Rc8+ puis Qd7+, qui attaque ton roi et ton pion a4.");
    expect(replyExplanation("8/6pk/7p/8/p5P1/2Q5/P7/2R3K1 w - - 0 38", pv[0], pv, { playedCp: -300, bestCp: 0 })).toContain("Il prépare Rc8+ puis Qd7+, qui attaque ton roi et ton pion a4.");
  });

  it("ne compte pas une attaque sur des pièces qui se protègent", () => {
    expect(replyPlan(fen, ["g4g3", "b7f3", "g3e1", "f3f1", "e1e5"])).toBeNull();
  });

  it("ne parle pas d'une pièce que ta ligne amène là plus tard", () => {
    expect(replyPlan("rnbqkbnr/pppp1ppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 0 1", ["e8e7", "e2e3", "g8f6"])).toBeNull();
    expect(replyPlan("r1bqkb1r/pppppppp/2n5/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", ["a7a6", "d1h5", "g7g6"])).toBeNull();
  });

  it("ne suit pas la ligne au-delà d'un coup qui n'est pas un échec", () => {
    expect(replyPlan(fen, ["g4g3", "b7f3", "g3g4", "f3f1", "g4e4"])).toBeNull();
  });
});

describe("replyExplanation sous échec", () => {
  it("une tour gardée ne reste pas en prise parce qu'un échec retient son gardien", () => {
    expect(replyExplanation("rnb1r1k1/ppp2ppp/8/1qRP4/1B6/1P6/P4PPP/3QR1K1 b - - 0 15", "e8e1")).not.toContain("reste en prise");
  });
});

describe("menace sur une pièce clouée", () => {
  it("dit que le fou menacé ne peut pas bouger, et par qui", () => {
    expect(solutionExplanation("8/8/1R2bk2/4p3/5p1p/3B1P2/4K3/8 w - - 0 1", "d3c4")).toContain("son fou e6, cloué par la tour b6");
  });

  it("oriente l'indice vers la pièce clouée, sans dire laquelle", () => {
    const fen = "8/8/1R2bk2/4p3/5p1p/3B1P2/4K3/8 w - - 0 1";
    expect(motifHint(fen, "d3c4")).toContain("Thème à chercher : une pièce clouée à attaquer.");
    expect(motifHint(fen, "d3c4")).not.toContain("fou");
    expect(missedThemeText(fen, "d3c4")).toBe("Tu rates une pièce clouée à attaquer.");
  });

  it("se tait quand la pièce peut prendre le cloueur", () => {
    expect(solutionExplanation("8/8/1Q2rk2/8/8/3B4/7K/8 w - - 0 1", "d3c4")).toMatch(/^(?!.*cloué).*sa tour e6/s);
  });
});

describe("but d'un coup calme", () => {
  const explain = (fen: string, uci: string) => solutionExplanation(fen, uci, undefined, true);

  it("nomme l'avant-poste du cavalier, sauf si un pion peut encore le chasser", () => {
    expect(explain("r2q1rk1/pp2bppp/2np1n2/8/4P1b1/2NB4/PPP1NPPP/R1BQ1RK1 w - - 8 9", "c3d5")).toContain("qu'aucun pion ne peut chasser");
    expect(explain("r2q1rk1/pp2bppp/2np1n2/8/4P1b1/2NB4/PPP1NPPP/R1BQ1RK1 w - - 8 9", "c3b5")).not.toContain("qu'aucun pion ne peut chasser");
  });

  it("nomme la tour sur la septième et les tours doublées", () => {
    expect(explain("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", "a1a7")).toContain("installe la tour sur la septième rangée");
    expect(explain("8/p5k1/P3p2p/3p1p1K/3P1P1P/4P3/7r/5r2 b - - 0 40", "f1h1")).toContain("double les tours");
  });

  it("relie les tours seulement quand une autre pièce quitte la rangée", () => {
    expect(explain("r1bqk2r/2ppn1pp/p1nb1p2/4p3/Np2P3/1B1P1N2/PPPB1PPP/R2Q1RK1 w kq - 2 10", "d1e2")).toContain("relie les tours");
    expect(explain("r4rk1/pQ1P1p2/7p/1N4p1/8/1P6/P5PK/3q4 b - - 1 34", "f8d8")).not.toContain("relie les tours");
  });

  it("donne de l'air à un roi roqué, pas à un roi resté au centre", () => {
    expect(explain("r5k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", "h2h3")).toContain("donne de l'air au roi");
    expect(explain("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", "e7e6")).toContain("libère le fou f8");
  });

  it("nomme le pion soutenu", () => {
    expect(explain("1r4nr/p1k2p1p/3pp3/q7/1p1PN1pN/P2B2P1/1PP1QPP1/2KR3R w - - 2 21", "c2c3")).toContain("soutient le pion d4");
  });

  it("active le roi en finale, pas au milieu de la partie", () => {
    expect(explain("8/7p/4pk2/2p2p2/1p6/5NP1/4B1P1/3N1K2 w - - 0 50", "f1f2")).toContain("active le roi");
    expect(explain("r5k1/1p3p1p/3p3r/1p1P4/8/P2BRNBb/1PP4P/4R1K1 b - - 1 26", "g8g7")).not.toContain("active le roi");
  });
});

describe("pion cloué sur sa colonne", () => {
  it("n'en parle pas quand il n'avait rien à prendre", () => {
    const text = replyExplanation("r4rk1/pQ3p2/3P3p/1N4p1/3R2q1/1P6/P5P1/6K1 b - - 0 1", "g4g3", ["g4g3"], { playedCp: -280, bestCp: -108 });
    expect(text).not.toContain("cloué");
  });

  it("le dit quand le clouage protège une pièce à sa portée, sans étiquette", () => {
    const text = replyExplanation("6k1/8/8/8/6q1/5r2/6P1/6K1 b - - 0 1", "g4g3", ["g4g3"], { playedCp: -900, bestCp: -800 });
    expect(text).toContain("Ton pion g2 est cloué contre ton roi.");
    expect(text).not.toContain("Clouage");
  });
});

describe("replyExplanation : priorités", () => {
  it("cite la tour attaquée avant une fourchette seulement déjouée", () => {
    const text = replyExplanation("4rk2/p1pQ1pp1/np5p/1N6/2P5/P5P1/5PKP/4qR2 w - - 0 21", "b5c7") ?? "";
    expect(text).toContain("e8");
  });
});
