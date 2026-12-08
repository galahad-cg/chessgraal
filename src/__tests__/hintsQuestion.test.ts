import { describe, it, expect } from "vitest";
import { playedThreatArrows, ignoredThreatLine, exerciseQuestion, opponentQuestion, weaknessQuestion, concession } from "../lib/hints";

describe("rappel de la menace", () => {
  const fen = "4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1";
  const question = opponentQuestion(fen)!;
  it("rappelle la menace exécutée, selon la réponse donnée", () => {
    const after = "4k3/8/8/8/1b6/P1N5/5PPP/4K3 b - - 0 1";
    expect(ignoredThreatLine(question, false, fen, after, "b4c3")).toBe("Je te l’avais dit.");
    expect(ignoredThreatLine(question, true, fen, after, "b4c3")).toBe("Tu l’avais pourtant vu.");
  });
  it("se tait si la pièce visée est partie ou si l'adversaire joue autre chose", () => {
    expect(ignoredThreatLine(question, false, fen, "4k3/8/8/3N4/1b6/8/P4PPP/4K3 b - - 1 1", "b4c3")).toBeNull();
    expect(ignoredThreatLine(question, false, fen, "4k3/8/8/8/1b6/P1N5/5PPP/4K3 b - - 0 1", "b4a3")).toBeNull();
  });
});

describe("exerciseQuestion", () => {
  it("cache le vrai coup selon le tirage : D est alors la bonne réponse", () => {
    const fen = "4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1";
    expect(exerciseQuestion(fen, () => 0.1)?.choices.at(-1)?.correct).toBe(true);
    expect(exerciseQuestion(fen, () => 0.9)?.choices.at(-1)?.correct).toBe(false);
  });


  it("pose toujours la question quand il y a une vraie menace", () => {
    for (let move = 1; move <= 30; move += 1) expect(exerciseQuestion(`4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 ${move}`)?.kind).toBe("capture");
  });

  it("ne la pose que sur une partie des positions calmes, sans changer d'avis", () => {
    const fens = Array.from({ length: 60 }, (_, move) => `4k3/8/8/8/1b6/2N5/PP3PPP/4K3 w - - 0 ${move + 1}`);
    const asked = fens.filter((fen) => exerciseQuestion(fen));
    expect(asked.length).toBeGreaterThan(10);
    expect(asked.length).toBeLessThan(35);
    expect(fens.filter((fen) => exerciseQuestion(fen))).toEqual(asked);
  });
});

describe("opponentQuestion", () => {
  const right = (fen: string) => opponentQuestion(fen)?.choices.filter((choice) => choice.correct).map((choice) => choice.text);

  it("trouve la pièce en prise, et une seule bonne réponse", () => {
    const fen = "4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1";
    expect(right(fen)).toEqual(["Prendre ton cavalier c3"]);
    expect(opponentQuestion(fen)?.revealed).toContain("Bxc3+");
    expect(opponentQuestion(fen)?.choices.at(-1)).toEqual({ text: "Rien d’immédiat", correct: false });
    expect(opponentQuestion(fen)?.choices.find((choice) => choice.correct)?.uci).toBe("b4c3");
  });

  it("propose toujours quatre réponses, avec une flèche sauf pour « Rien d’immédiat »", () => {
    // Only attacked piece: the quiet moves of the bishop and the king complete the answers.
    for (const fen of ["4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1", "4k3/8/8/8/1b6/2N5/PP3PPP/4K3 w - - 0 1", "4k3/4n3/8/3P4/8/8/8/4R1K1 w - - 0 1"]) {
      const choices = opponentQuestion(fen)!.choices;
      expect(choices).toHaveLength(4);
      expect(new Set(choices.map((choice) => choice.text)).size).toBe(4);
      expect(choices.filter((choice) => choice.correct)).toHaveLength(1);
      expect(choices.slice(0, 3).every((choice) => choice.uci)).toBe(true);
    }
  });

  it("peut cacher le vrai coup : trois leurres fléchés, et la bonne réponse est « Un autre coup » (D)", () => {
    const fen = "4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1";
    const question = opponentQuestion(fen, Math.random, true)!;
    expect(question.choices).toHaveLength(4);
    expect(question.choices.slice(0, 3).every((choice) => choice.uci && !choice.correct && choice.uci !== "b4c3")).toBe(true);
    expect(question.choices[3]).toEqual({ text: "Un autre coup", correct: true });
    expect(question.reveal).toEqual({ uci: "b4c3" });
    expect(question.confirmed).toMatch(/Bxc3+/);
  });

  it("ne cache jamais le vrai coup d'une position calme", () => {
    expect(opponentQuestion("4k3/4n3/8/3P4/8/8/8/4R1K1 w - - 0 1", Math.random, true)?.choices.at(-1)).toEqual({ text: "Rien d’immédiat", correct: true });
  });

  it("complète d'abord par une attaque sur une pièce libre", () => {
    const texts = opponentQuestion("4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1")!.choices.map((choice) => choice.text);
    expect(texts.some((text) => text.startsWith("Attaquer ton pion"))).toBe(true);
  });

  it("ne propose ni échec ni promotion en leurre", () => {
    // a1=Q+ would be a real threat: the answer must not rank it wrong.
    const choices = opponentQuestion("4k3/8/8/8/1b6/2N5/p4PPP/4K3 w - - 0 1")!.choices;
    expect(choices.some((choice) => choice.uci === "a2a1" || choice.uci === "b4d2")).toBe(false);
  });

  it("renonce à la question si l'adversaire n'a pas de quoi remplir quatre réponses", () => {
    // The black king has no move: neither a capture nor a quiet move to offer.
    expect(opponentQuestion("k7/N7/8/8/8/8/1R6/R5K1 w - - 0 1")).toBeNull();
  });

  it("donne à un leurre la flèche de sa meilleure prise", () => {
    // e4 is defended twice: Nxe4 loses less there than Rxe4.
    const question = opponentQuestion("4r1k1/8/8/2n5/4P3/3P1P2/8/6K1 w - - 0 1");
    expect(question?.choices.find((choice) => choice.correct)).toMatchObject({ text: "Prendre ton pion d3", uci: "c5d3" });
    expect(question?.choices.find((choice) => choice.text === "Prendre ton pion e4")).toMatchObject({ correct: false, uci: "c5e4" });
  });

  it("préfère le mat en un à une prise", () => {
    const fen = "4r1k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 1";
    expect(right(fen)).toEqual(["Te mater en un coup"]);
    expect(opponentQuestion(fen)?.revealed).toContain("Re1#");
  });

  it("répond « Rien d’immédiat » quand la pièce attaquée est défendue", () => {
    // Knight defended by a pawn: the exchange wins nothing.
    const fen = "4k3/8/8/8/1b6/2N5/PP3PPP/4K3 w - - 0 1";
    expect(right(fen)).toEqual(["Rien d’immédiat"]);
    expect(opponentQuestion(fen)?.choices.at(-1)?.text).toBe("Rien d’immédiat");
    expect(opponentQuestion(fen)?.choices.map((choice) => choice.text)).toContain("Prendre ton cavalier c3");
    expect(opponentQuestion(fen)?.revealed).toBe("Non : ton cavalier c3 est attaqué une fois et défendu une fois. Il ne risque rien.");
    expect(opponentQuestion(fen)?.confirmed).toBe("Oui, rien d’immédiat : tu as les mains libres.");
    expect(opponentQuestion(fen)?.kind).toBe("calm");
    expect(opponentQuestion(fen)?.reveal).toEqual({ square: "c3", attackerSquares: ["b4"], defenderSquares: ["b2"] });
  });

  it("« Rien d’immédiat » : chaque mauvaise réponse est expliquée par sa propre pièce", () => {
    const fen = "4k3/8/8/8/1b6/2N5/PP3PPP/4K3 w - - 0 1";
    const choices = opponentQuestion(fen)!.choices;
    const take = choices.find((choice) => choice.text === "Prendre ton cavalier c3")!;
    expect(take.revealed).toBe("Non : prendre ton cavalier c3 ne lui rapporterait rien. Ton cavalier c3 est attaqué une fois et défendu une fois.");
    expect(take.reveal).toEqual({ square: "c3", attackerSquares: ["b4"], defenderSquares: ["b2"] });
    // Every wrong answer carries its own text: none falls back on a piece it does not name.
    for (const choice of choices.filter((item) => !item.correct)) expect(choice.revealed).toBeTruthy();
  });

  it("donne la raison de la menace après une mauvaise réponse", () => {
    expect(opponentQuestion("4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1")?.revealed).toBe("Non : il menace Bxc3+. Ton cavalier c3 n’a aucun défenseur.");
    expect(opponentQuestion("4k3/8/8/3p4/2N5/1P6/P4PPP/4K3 w - - 0 1")?.revealed).toBe("Non : il menace dxc4. Son pion vaut moins que ton cavalier c4 : l’échange lui profite.");
    expect(opponentQuestion("6k1/8/1b2n3/8/3B4/2P5/8/6K1 w - - 0 1")?.revealed).toMatch(/^Non : il menace [BN]xd4\+?\. Compte sur d4 : deux attaquants, un seul défenseur\.$/);
  });

  it("confirme la bonne réponse en relançant la réflexion", () => {
    expect(opponentQuestion("4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1")?.confirmed).toMatch(/^(Oui : il menace Bxc3\+\.|Exact, il vise Bxc3\+\.)$/);
    expect(opponentQuestion("4r1k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 1")?.confirmed).toBe("Oui : il menace Re1#.");
  });

  it("à gain égal, nomme la prise de la pièce la moins chère et la montre", () => {
    // The c3 knight is pinned: Nxd5 and Qxd5 both win the pawn.
    const question = opponentQuestion("rnbqk2r/ppp1nppp/8/3P4/1bp5/2N5/PP3PPP/R1BQKBNR w KQkq - 0 7");
    expect(question?.revealed).toContain("Nxd5");
    expect(question?.reveal).toEqual({ uci: "e7d5" });
  });

  it("voit la prise gagnante quand le défenseur est cloué", () => {
    // The d2 pawn defends c3 but it is pinned on the d file: Bxc3 does win the knight.
    expect(right("3rk3/8/8/8/1b6/2N5/3P4/3K4 w - - 0 1")).toEqual(["Prendre ton cavalier c3"]);
  });

  it("voit la batterie derrière la première pièce", () => {
    // Pawn e4 defended by the queen alone: the recapture Qxe4 loses the queen to Rxe4, so the pawn falls.
    expect(right("4r1k1/4r3/8/8/4P3/8/4Q3/6K1 w - - 0 1")).toEqual(["Prendre ton pion e4"]);
  });

  it("ne pose pas la question quand aucune pièce n'est attaquée", () => {
    expect(opponentQuestion("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")).toBeNull();
  });

  it("ne compte pas la prise d'une pièce clouée", () => {
    // The black knight is pinned: it attacks the pawn without being able to take it.
    expect(right("4k3/4n3/8/3P4/8/8/8/4R1K1 w - - 0 1")).toEqual(["Rien d’immédiat"]);
    expect(opponentQuestion("4k3/4n3/8/3P4/8/8/8/4R1K1 w - - 0 1")?.choices.find((choice) => choice.text === "Prendre ton pion d5")?.uci).toBe("e7d5");
  });

  it("ne la pose pas en échec", () => {
    expect(opponentQuestion("4k3/8/8/8/8/8/4r3/4K3 w - - 0 1")).toBeNull();
  });
});

describe("concession (ce que l'erreur adverse offre)", () => {
  it("nomme la pièce gagnée", () => {
    expect(concession("4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1", ["d1d5", "e8e7", "d5d1"])).toBe("Tu peux maintenant gagner un fou.");
  });
  it("ne dit rien quand la ligne ne gagne rien", () => {
    expect(concession("4k3/8/8/8/8/8/8/3RK3 w - - 0 1", ["d1d2", "e8e7", "d2d1"])).toBeNull();
  });
  it("annonce le mat forcé", () => {
    expect(concession("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", ["a1a8"])).toBe("Tu peux maintenant forcer le mat en 1.");
  });
});

describe("concession : pièce clouée", () => {
  it("dit le clouage et le coup qui augmente la pression", () => {
    expect(concession("8/8/1R2bk2/8/7P/8/8/4KB2 w - - 0 1", ["f1c4", "f6f5", "c4e6", "f5e4"])).toBe("Tu peux maintenant gagner un fou cloué par la tour b6 : Bc4 augmente la pression.");
  });
});

describe("playedThreatArrows", () => {
  it("le pion qui attaque le fou en g5 : une flèche f6 → g5 ; un coup sans menace n'en donne aucune", () => {
    const fen = "rnbqkbnr/pppppppp/8/6B1/8/8/PPPPPPPP/RN1QKBNR b KQkq - 0 1";
    expect(playedThreatArrows(fen, "f7f6")).toEqual(["f6g5"]);
    expect(playedThreatArrows(fen, "a7a6")).toEqual([]);
  });
});

describe("weaknessQuestion", () => {
  const hanging = "2b1k2r/8/p7/3n4/8/8/6PP/3R2K1 w - - 0 1";

  it("demande la pièce adverse mal gardée que vise le meilleur coup, parmi trois autres", () => {
    const question = weaknessQuestion(hanging, "d1d5", () => 0.5)!;
    expect(question.choices).toHaveLength(4);
    expect(question.choices.filter((choice) => choice.correct)).toEqual([{ text: "Son cavalier d5", correct: true, square: "d5" }]);
    // Two decoys drawn on the board; the third gives its place to « the other one ».
    expect(question.choices.slice(0, 3).every((choice) => choice.square)).toBe(true);
    expect(question.choices[3]).toEqual({ text: "Une autre pièce", correct: false });
    expect(question.confirmed).toBe("Oui. Son cavalier d5 n’a aucun défenseur. À toi de jouer.");
    expect(question.revealed).toBe("Non : regarde son cavalier d5. Son cavalier d5 n’a aucun défenseur.");
  });

  it("explique l'échange quand l'attaquant vaut moins que la pièce défendue", () => {
    const question = weaknessQuestion("2b1k2r/8/p3p3/3n4/4P3/8/6PP/3R2K1 w - - 0 1", "e4d5")!;
    expect(question.revealed).toContain("Ton pion vaut moins que son cavalier d5 : l’échange te profite.");
  });

  it("se tait si le meilleur coup vise autre chose ou si l'adversaire menace", () => {
    expect(weaknessQuestion(hanging, "g2g3")).toBeNull();
    expect(weaknessQuestion(hanging, undefined)).toBeNull();
    // The black knight attacks the undefended white rook on c3: it is no longer « rien ne te menace ».
    expect(weaknessQuestion("2b1k2r/8/p7/3n4/8/2R5/6PP/3R2K1 w - - 0 1", "d1d5")).toBeNull();
  });
});
