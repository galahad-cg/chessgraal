import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { deflectionMotif, deflectionText, lineDeflection } from "../lib/deflection";
import { detectTacticalMotifs } from "../lib/tactical";
import { bestMoveTheme, replyExplanation } from "../lib/hints";
import { detectExtraMotifs } from "../lib/tacticalExtra";

describe("surcharge et déviation", () => {
  it("voit la surcharge : la dame garde deux pièces, reprendre lâche l'autre", () => {
    const found = lineDeflection("3r2k1/5pp1/p2p3B/b3p3/q3P1PQ/2p2P1P/Pr3R2/2KR4 b - - 0 41", ["b2f2", "h4f2", "g7h6"]);
    expect(found?.kind).toBe("overload");
    expect(deflectionText(found!, "ton")).toBe("surcharge : ta dame h4 ne peut pas reprendre sans lâcher ton fou h6");
  });
  it("voit la déviation vers un mat, même quand le moteur ne prend pas le leurre", () => {
    const found = lineDeflection("3r2k1/2p3pp/p4p2/8/2R1QPq1/1r5n/7P/4NR1K w - - 3 33", ["c4d4", "b3b8"]);
    expect(found).toMatchObject({ kind: "deflection", mate: true });
    expect(deflectionText(found!, "son")).toBe("déviation : sa tour d8 ne peut pas prendre en d4 sans lâcher e8, et c’est mat");
  });
  it("voit la surcharge quand le roi ne pouvait pas prendre tant que le défenseur gardait la pièce", () => {
    // Nxf6+ Nxf6: the knight d7 no longer guards e5, and the king takes the rook, which it could not do before.
    const found = lineDeflection("r1b3k1/p2n1p2/1pp2p1p/2Ppr2N/1P1K4/5PP1/P6P/R4B1R w - - 1 24", ["h5f6", "d7f6", "d4e5"]);
    expect(found?.kind).toBe("overload");
    expect(found?.blow.captured).toBe("r");
  });
  it("dit le mat même si une simple reprise punissait déjà", () => {
    expect(lineDeflection("r4rk1/1p3ppp/4bn2/q2p4/3R4/2N2PP1/PpPQ2BP/1K2R3 b - - 3 18", ["b7b5"])?.mate).toBe(true);
  });
  it("ne prend pas une dame en prise pour un leurre", () => {
    expect(lineDeflection("2kr4/pp3p2/n1p2q1p/2bQrp2/6P1/P1N3P1/1PP1NP2/2K2R1R b - - 1 21", ["c6d5"])).toBeNull();
  });
  it("se tait quand reprendre coûte déjà sur la case même", () => {
    expect(lineDeflection("rnb2rk1/ppp1nppp/8/3P4/1q6/1PN5/P4PPP/R1B1QRK1 w - - 5 15", ["a2a4"])).toBeNull();
  });
  it("se tait quand un autre défenseur garde encore la pièce", () => {
    expect(lineDeflection("2kr4/pp3ppp/n1p1rq1n/2b2p2/5B2/2N2QP1/PPP2P1P/2KR2NR w - - 12 15", ["d1d8"])).toBeNull();
  });
  it("donne le thème sans la solution", () => {
    expect(bestMoveTheme("3r2k1/2p3pp/p4p2/8/2R1QPq1/1r5n/7P/4NR1K w - - 3 33", "c4d4")).toBe("une déviation");
  });
  it("le dit dans la bulle quand c'est l'adversaire qui la joue", () => {
    const fen = "rnb1k2r/ppp1nppp/3P4/8/2q5/8/PP2NPPP/R1BQ1RK1 b kq - 0 12";
    const text = replyExplanation(fen, "c7d6", ["c7d6", "b2b3"], { playedCp: -300, bestCp: 0 });
    expect(text).toContain("urcharge : ta dame d1 ne peut pas reprendre sans lâcher ton cavalier e2");
  });
  it("le signale au Bilan, sans dire à qui est la pièce", () => {
    const fenBefore = "3r2k1/5pp1/p2p3B/b3p3/q3P1PQ/2p2P1P/Pr3R2/2KR4 b - - 0 41";
    expect(deflectionMotif({ san: "Rxf2", uci: "b2f2", fenBefore })).toMatchObject({ type: "overload", description: "Après Rxf2, la dame h4 ne peut pas reprendre sans lâcher le fou h6." });
    const chess = new Chess(fenBefore);
    const move = chess.move("Rxf2");
    expect(detectExtraMotifs({ san: move.san, uci: "b2f2", color: "b", fenBefore, fenAfter: chess.fen(), moveNumber: 41 }, new Chess(fenBefore), chess).some((motif) => motif.type === "overload")).toBe(false);
  });
});

describe("déviation par un échec", () => {
  it("voit le roi chassé d'une case qu'il gardait", () => {
    const found = lineDeflection("rn1q1bnr/pp2pkp1/2p3bp/8/6PP/2N2N2/PPPP1P2/R1BQK2R w KQ - 0 9", ["f3e5", "f7e8", "e5g6"]);
    expect(deflectionText(found!, "son")).toBe("déviation : l’échec chasse son roi f7, qui lâche son fou g6");
  });
  it("voit le roi qui ne peut pas reprendre le leurre sans lâcher une pièce", () => {
    const found = lineDeflection("8/7p/1p4p1/p2kp3/4n3/P3K2P/2PB2P1/8 w - - 2 45", ["c2c4", "d5c4", "e3e4"]);
    expect(deflectionText(found!, "son")).toBe("déviation : son roi d5 ne peut pas prendre en c4 sans lâcher son cavalier e4");
  });
  it("n'appelle pas déviation une enfilade : le roi chassé n'a rien lâché, il masquait la tour", () => {
    expect(lineDeflection("7r/2B3k1/2p3bp/1pn3p1/1P6/8/P4PPP/4R1K1 w - - 0 28", ["c7e5", "g7f7", "e5h8"])).toBeNull();
  });
});

describe("élimination du défenseur", () => {
  it("lit sur la ligne la pièce prise qui gardait la case du coup suivant, même sans reprise", () => {
    const found = lineDeflection("8/3kq3/p2pNnnp/1p1B4/P7/2Q2N2/2P3PP/6K1 b - - 0 34", ["f6d5", "c3d4", "e7e6"]);
    expect(deflectionText(found!, "son")).toBe("élimination du défenseur : son fou d5 ne garde plus son cavalier e6");
    // After “Nxd5 to capture a bishop”, the bishop is not named twice.
    expect(deflectionText(found!, "son", true)).toBe("élimination du défenseur : la prise en d5 laisse son cavalier e6 sans garde");
  });
  it("n'appelle pas élimination la pièce qui prend deux fois : c'est une attaque double", () => {
    expect(lineDeflection("r3kb1r/ppp1qppp/2n2n2/8/2B3b1/1QNp1N2/PP3PPP/R1B2K1R w kq - 4 10", ["b3b7", "a8b8", "b7c6"])).toBeNull();
  });
  const knight = "r2qkbnr/ppp1pppp/2n5/3pP3/6b1/5N2/PPPPBPPP/RNBQK2R b KQkq - 4 4";
  const mate = "2r1brk1/4qppp/4pn2/p2p2B1/1p5Q/2P5/P1B1NPP1/2R4K w - - 4 26";
  it("voit la pièce qui tombe une fois son défenseur pris", () => {
    const found = lineDeflection(knight, ["g4f3", "e2f3", "c6e5"]);
    expect(found?.kind).toBe("removal");
    expect(deflectionText(found!, "ton")).toBe("élimination du défenseur : ton cavalier f3 ne garde plus ton pion e5");
  });
  it("voit le mat qu'un défenseur empêchait", () => {
    const found = lineDeflection(mate, ["g5f6"]);
    expect(found).toMatchObject({ kind: "removal", mate: true });
    expect(deflectionText(found!, "son")).toBe("élimination du défenseur : son cavalier f6 ne garde plus h7, et c’est mat");
  });
  it("se tait quand un autre défenseur garde encore la pièce", () => {
    expect(lineDeflection("r2qk2r/1bppn1pp/p4p2/n2Np3/1b2P3/1B1P1N2/PP1BQPPP/2R2RK1 b kq - 4 14", ["a5b3"])).toBeNull();
  });
  it("ne parle ni de simple échange ni de pièce en prise en plus du motif", () => {
    const fen = "r4rk1/1p3ppp/1p1p1b2/3Pn3/5Bb1/3B4/PPP1NPPP/R4RK1 b - - 1 14";
    const text = replyExplanation(fen, "e5d3", ["e5d3", "c2d3", "g4e2"], { playedCp: -300, bestCp: 0 });
    expect(text).toContain("limination du défenseur : ton fou d3 ne garde plus ton cavalier e2");
    expect(text).not.toContain("simple échange");
    expect(text).not.toContain("reste en prise");
    expect(text).not.toContain("puis le fou prend");
  });
  it("se tait quand le moteur ne reprend pas et ne perd pas ce qui devait tomber", () => {
    const fen = "r2q1rk1/pp3ppp/3p1b2/3Pn3/1Q4b1/3B4/PPP1NPPP/R1B2RK1 b - - 4 12";
    expect(lineDeflection(fen, ["e5d3"])?.kind).toBe("removal");
    const line = ["e5d3", "b4g4", "d3c1", "a1c1", "f6b2", "c1b1", "b2e5", "b1b7"];
    expect(lineDeflection(fen, line)).toBeNull();
    expect(replyExplanation(fen, "e5d3", line, { playedCp: -300, bestCp: 0 })).not.toContain("limination");
  });
  it("le dit encore quand le moteur refuse de reprendre parce que ça coûte plus", () => {
    expect(lineDeflection(mate, ["g5f6", "h7h6", "f6e7", "g7g5"])?.kind).toBe("removal");
  });
  it("donne le thème et le signale au Bilan", () => {
    expect(bestMoveTheme(knight, "g4f3")).toBe("une élimination du défenseur");
    expect(deflectionMotif({ san: "Bxf3", uci: "g4f3", fenBefore: knight })).toMatchObject({ type: "removal", description: "Après Bxf3, le cavalier f3 ne garde plus le pion e5." });
  });
});

describe("déviation par un échec", () => {
  it("lit le sacrifice avec échec : la tour qui prend ne garde plus la dame", () => {
    const found = lineDeflection("4rr1k/1p4p1/p6p/3R4/P7/1P3P1P/1qQ3P1/2R4K b - - 3 28", ["e8e1", "c1e1", "b2c2"]);
    expect(found?.kind).toBe("deflection");
    expect(found && deflectionText(found, "son")).toBe("déviation : sa tour c1 ne peut pas prendre en e1 sans lâcher sa dame c2");
  });
  it("lit l’échec qui chasse le roi gardien, même quand la pièce qui donne échec frappe ensuite", () => {
    const found = lineDeflection("8/7p/pB4p1/P2b4/2k1p2P/1rp1P1P1/4KP2/3R4 w - - 2 41", ["d1d4", "c4b5", "d4d5"]);
    expect(found && deflectionText(found, "son")).toBe("déviation : l’échec chasse son roi c4, qui lâche son fou d5");
  });
  it("ne prend pas une fourchette pour une déviation : la dame tombait de toute façon", () => {
    expect(lineDeflection("2kr3r/1ppqb3/p4pp1/7b/2NpP3/4BP1P/PPQ1K3/R6R w - - 0 21", ["c4b6", "c8b8", "b6d7"])).toBeNull();
  });
});

describe("déviation : pièce qui faisait écran, échange égal, promotion", () => {
  it("lit la pièce qui faisait écran : reprendre découvre ce qu’elle masquait", () => {
    // Qxg7 hxg7: the pawn h6 blocked the h-file, Rxh5+ takes the queen behind it.
    const found = lineDeflection("5q1r/6R1/ppk1p2P/3bPp1Q/PPpPp3/B1P1P3/7K/8 b - - 2 36", ["f8g7", "h6g7", "h8h5"]);
    expect(found).toMatchObject({ kind: "overload", shield: true });
    expect(deflectionText(found!, "son")).toBe("surcharge : son pion h6 ne peut pas reprendre sans découvrir sa dame h5");
  });
  it("garde l’élimination du défenseur quand la pièce qui reprend faisait aussi écran", () => {
    // Qxd7 takes the queen that guarded e7; the bishop e6 that recaptures also blocked the e-file, but the removal comes first.
    const found = lineDeflection("r4rk1/3qbppp/p2pb3/2p5/Q1PP4/5N2/P4PPP/R1B1R1K1 w - - 0 16", ["a4d7", "e6d7", "e1e7"]);
    expect(found).toMatchObject({ kind: "removal" });
    expect(found?.shield).toBeUndefined();
  });
  it("lit le leurre qui ne rapporte qu’après la reprise : la dame qui a pris tombe ensuite", () => {
    // Qc3 Qxc3 Rxd8+ Kg7 bxc3: the queen c7 guarded d8, the trade on c3 pays off two moves later.
    const found = lineDeflection("3r1k2/2q1pp2/p5p1/1p4P1/8/4Q3/PPPR4/2K5 w - - 1 29", ["e3c3", "c7c3", "d2d8", "f8g7", "b2c3"]);
    expect(found && deflectionText(found, "son")).toBe("déviation : sa dame c7 ne peut pas prendre en c3 sans lâcher sa tour d8");
  });
  it("compte la promotion reprise pour un pion, pas pour une dame", () => {
    // c8=Q+ Kxc8 Kxd6: the king d7 guarded the rook.
    expect(lineDeflection("8/2Pk1p1p/3rp3/1pK3P1/1P6/8/5P2/8 w - - 0 38", ["c7c8q", "d7c8", "c5d6"])?.kind).toBe("deflection");
  });
  it("lit l’échange des tours qui dévie le roi d’une finale de pions gagnante", () => {
    expect(lineDeflection("8/1pr5/1K1k4/PR6/8/8/8/8 w - - 1 57", ["b5d5", "d6d5", "b6c7", "d5c4", "c7b7"])?.kind).toBe("deflection");
  });
});

describe("double échec", () => {
  const fenBefore = "4k3/8/8/8/8/8/4B3/4R1K1 w - - 0 1";
  it("donne le thème", () => {
    expect(bestMoveTheme(fenBefore, "e2b5")).toBe("un double échec");
  });
  it("le signale au Bilan, sans le prendre pour un simple échec à la découverte", () => {
    const chess = new Chess(fenBefore);
    const move = chess.move("Bb5+");
    const motifs = detectTacticalMotifs({ san: move.san, uci: "e2b5", color: "w", fenBefore, fenAfter: chess.fen(), moveNumber: 1 } as never, { mate: null } as never);
    expect(motifs.map((motif) => motif.type)).toContain("double-check");
    expect(motifs.map((motif) => motif.type)).not.toContain("discovered-check");
  });
});
