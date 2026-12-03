import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { capturePunishment, skippedCapture, replyExplanation, explainRejectedMove, lineWalkthrough, materialComparison } from "../lib/hints";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("explainRejectedMove", () => {
  it("signale une tour laissée sans défenseur par un coup de roi", () => {
    // The white king on e2 defends the d1 rook, attacked by the black d8 rook. Re3 leaves it without a defender.
    const text = explainRejectedMove({
      fenBefore: "3r3k/8/8/8/8/8/4K3/3R4 w - - 0 1",
      fenAfter: "3r3k/8/8/8/8/4K3/8/3R4 b - - 1 1",
      color: "w",
    });
    expect(text).toBe("Ta tour d1 est laissée en prise et peut être capturée gratuitement.");
  });

  it("signale un cavalier déplacé sur une case attaquée et non défendue", () => {
    // Nc3: the black g7 bishop attacks c3, which nothing protects.
    const text = explainRejectedMove({
      fenBefore: "4k3/6b1/8/8/8/8/8/1N2K3 w - - 0 1",
      fenAfter: "4k3/6b1/8/8/8/2N5/8/4K3 b - - 1 1",
      color: "w",
    });
    expect(text).toBe("Ton cavalier c3 est laissé en prise et peut être capturé gratuitement.");
  });

  it("commence toujours la phrase par une majuscule", () => {
    const text = explainRejectedMove({
      fenBefore: "3r3k/8/8/8/8/8/4K3/3R4 w - - 0 1",
      fenAfter: "3r3k/8/8/8/8/4K3/8/3R4 b - - 1 1",
      color: "w",
    });
    expect(text?.charAt(0)).toBe("T");
  });

  it("ne signale pas une case attaquée mais défendue", () => {
    // Same Nc3, but the b2 pawn protects the square.
    expect(
      explainRejectedMove({
        fenBefore: "4k3/6b1/8/8/8/8/1P6/1N2K3 w - - 0 1",
        fenAfter: "4k3/6b1/8/8/8/2N5/1P6/4K3 b - - 1 1",
        color: "w",
      }),
    ).toBeNull();
  });

  it("n'impute pas au coup une pièce qui était déjà sans défenseur", () => {
    // The c3 knight was already attacked and undefended; Rd1 changes nothing.
    expect(
      explainRejectedMove({
        fenBefore: "4k3/6b1/8/8/8/2N5/8/4K3 w - - 0 1",
        fenAfter: "4k3/6b1/8/8/8/2N5/8/3K4 b - - 1 1",
        color: "w",
      }),
    ).toBeNull();
  });

  it("renvoie null pour un coup tranquille", () => {
    const fenAfter = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    expect(explainRejectedMove({ fenBefore: START, fenAfter, color: "w" })).toBeNull();
  });

  const QUEEN_TRADE_BEFORE = "rnb1k2r/ppp1nppp/8/3P4/4q3/1P1Q4/P3NPPP/R1B2RK1 w kq - 0 1";
  const QUEEN_TRADE_AFTER = "rnb1k2r/ppp1nppp/8/3P4/3Qq3/1P6/P3NPPP/R1B2RK1 b kq - 0 1";

  it("ne dit pas la pièce perdue quand la réponse du moteur est un échange de dames", () => {
    const input = { fenBefore: QUEEN_TRADE_BEFORE, fenAfter: QUEEN_TRADE_AFTER, color: "w" as const };
    expect(explainRejectedMove(input)).toContain("en prise");
    expect(explainRejectedMove({ ...input, replyUci: "e4d4" })).toBeNull();
    expect(explainRejectedMove({ ...input, replyUci: "e4e2" })).toContain("en prise");
  });

  it("appelle reprise, et non pièce qui tombe, la prise de la pièce qui vient de prendre autant", () => {
    const candidate = "4Rk2/8/8/8/8/8/8/6K1 b - - 0 1";
    const scores = { playedCp: 31, bestCp: 139 };
    expect(replyExplanation(candidate, "f8e8", undefined, scores, "r", { playedTo: "e8" })).toContain("Il répond Kxe8 et reprend ta tour.");
    expect(replyExplanation(candidate, "f8e8", undefined, scores, "p", { playedTo: "e8" })).toContain("la tour tombe");
  });

  it("ne dit pas qu'une réponse ne menace rien quand le coup perd du matériel", () => {
    const candidate = "rnbqkbnr/ppp2ppp/4p3/4P3/2pP4/8/PP3PPP/RNBQKBNR b KQkq - 0 5";
    const text = replyExplanation(candidate, "f8b4", ["f8b4", "c1d2", "b4d2", "d1d2"], { playedCp: -21, bestCp: 58 }, undefined, { material: { text: "", played: -1 } });
    expect(text).toContain("Il répond Bb4+.");
  });

  it("ne dit pas qu'un pion est attaqué quand la ligne ne le prend pas, et explique le roque", () => {
    // Nxd5 right away would lose the queen, pinned on the king after Nd4: the engine castles first.
    const steps = lineWalkthrough("rnb1k2r/ppp1nppp/8/3P4/4q3/1P6/P3NPPP/R1BQ1RK1 w kq - 0 12", ["f1e1", "e8g8", "c1a3", "e7g6"], 96);
    expect(steps?.[0].text).toContain("Vise sa dame derrière ton cavalier e2 : dès qu’il bouge, elle est attaquée.");
    expect(steps?.[0].cues?.map(({ uci, say }) => [uci, say])).toEqual([["e1e4", "sa dame derrière"]]);
    expect(steps?.[1].text).toContain("Il sort son roi de la colonne e, où ta tour le vise.");
    expect(steps?.[1].text).not.toContain("attaqué");
  });

  it("repère la prise évitée et dit ce qu'elle coûterait d'après le moteur", () => {
    const fen = "rnb1k2r/ppp1nppp/8/3P4/4q3/1P6/P3NPPP/R1BQR1K1 b kq - 1 12";
    const capture = skippedCapture(fen, ["e8g8", "c1a3"]);
    expect(capture?.san).toBe("Nxd5");
    const bait = capturePunishment(capture!, { mate: null, pv: ["e2d4", "e8g8", "e1e4"] }, "O-O");
    expect(bait?.text).toBe("Ton pion d5 est un appât : s’il le prenait au lieu de roquer, Nd4 ouvrirait la colonne e et ta tour clouerait sa dame sur son roi.");
    // The king is still on e8: the board goes back to before castling.
    expect(bait?.cues?.map(({ uci, kind, say }) => [uci, kind, say])).toEqual([["e7d5", "capture", "s’il le prenait"], ["e2d4", "move", "Nd4"], ["e1e8", "pin", "clouerait sa dame"]]);
    expect(bait?.cues?.[0].fen).toBe(fen);
    expect(capturePunishment(capture!, { mate: null, pv: ["h2h3", "e8g8", "g1h1"] }, "O-O")).toBeNull();
    const rook = new Chess("5r1k/pp3ppp/5n2/3P4/8/1P6/P4PPP/2B3K1 b - - 0 1").move("Nxd5");
    const lost = capturePunishment(rook, { mate: null, pv: ["c1a3", "a7a6", "a3f8"] }, "Rd8");
    expect(lost?.text).toBe("S’il jouait Nxd5 au lieu de Rd8, Ba3 lui coûterait sa tour.");
    expect(lost?.cues?.map(({ uci, kind, say }) => [uci, kind, say])).toEqual([["f6d5", "capture", "S’il jouait"], ["c1a3", "move", "Ba3"], ["a3f8", "gain", "coûterait sa tour"]]);
    // The rook falls later in the line: the board shows the position just before. The king on h8 cannot recapture it.
    expect(lost?.cues?.[2].fen).toContain("5r1k/1p3ppp/p7/3n4/8/BP6/P4PPP/6K1");
    const mated = capturePunishment(rook, { mate: 3, pv: ["c1a3"] }, "O-O");
    expect(mated?.text).toBe("S’il jouait Nxd5 au lieu de roquer, Ba3 mènerait au mat.");
    expect(mated?.cues?.map(({ uci }) => uci)).toEqual(["f6d5", "c1a3"]);
    // Capture played later in the line: it is not avoided.
    expect(skippedCapture(fen, ["e8g8", "c1a3", "e4d5"])).toBeNull();
  });

  it("dit d'où vient l'écart quand rien ne tombe et qu'aucun bilan n'est affiché", () => {
    const candidate = "rnbqkbnr/ppp2ppp/4p3/4P3/2pP4/8/PP3PPP/RNBQKBNR b KQkq - 0 5";
    const text = replyExplanation(candidate, "f8b4", ["f8b4", "c1d2", "b4d2", "d1d2"], { playedCp: -300, bestCp: 58 });
    expect(text).toContain("Rien ne tombe tout de suite.");
  });

  it("n'annonce pas une perte que la suite de la ligne rattrape", () => {
    const fen = "r2qk1nr/2p3b1/p6p/1p1pnp1b/3N2p1/1BN1P1BP/PPPQ1PP1/2KR3R w kq - 0 15";
    const best = ["d4e6", "d8e7", "e6g7", "e8f8", "g7f5", "e7f7", "f5d4"];
    const played = ["d8h4", "c3d5", "e5c4", "d5c7", "e8f7", "c7a8", "g8e7"];
    // The bishop lost on h4 is recaptured with the a8 rook on the seventh half-move.
    expect(materialComparison(fen, "g3h4", played, best)).toBeNull();
    expect(materialComparison(fen, "g3h4", played.slice(0, 4), best)?.played).toBeLessThan(0);
  });

  it("dit simplement qu'une pièce sans défenseur est en prise", () => {
    const text = replyExplanation("r3k3/8/8/8/8/8/P5K1/8 b - - 0 1", "e8e7", undefined, { playedCp: -88, bestCp: 62 });
    expect(text?.split("\n")).toContain("Ton pion a2 reste en prise.");
  });

  it("signale un pion qui reste attaqué deux fois pour un défenseur après une réponse tranquille", () => {
    // After Nf3, Ng4 and Bg7 aim at e5 (2 attackers, 1 defender); Black plays c6 with no new threat.
    const text = replyExplanation("rnbqk2r/ppppppbp/6p1/4P3/6n1/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 0 1", "c7c6");
    expect(text).toContain("pion e5 reste attaqué 2 fois pour 1 défenseur");
  });

  it("n'annonce pas de perte quand le joueur vient de prendre autant de matériel", () => {
    const fen = "rnb1k2r/ppp1ppbp/6p1/4P3/6B1/2N5/PPP2PPP/R1B1K1NR b KQkq - 0 1";
    const pv = ["c8g4", "g1f3", "b8c6"];
    expect(replyExplanation(fen, "c8g4", pv)).toContain("tu perds 3 points de matériel");
    expect(replyExplanation(fen, "c8g4", pv, undefined, "n")).not.toContain("tu perds");
    // The material balance is already displayed: a second one would contradict it.
    expect(replyExplanation(fen, "c8g4", pv, undefined, undefined, { material: { text: "", played: -3 } })).not.toContain("tu perds");
  });

  it("avec les scores, une capture en infériorité défensive tient en une phrase puis le score", () => {
    const text = replyExplanation("rnb1k2r/ppp1ppbp/6p1/4P3/6B1/2N5/PPP2PPP/R1B1K1NR b KQkq - 0 1", "c8g4", undefined, { playedCp: -131, bestCp: 62 });
    expect(text?.split("\n")).toEqual([expect.stringMatching(/^Bxg4 : le fou tombe\. /), expect.stringMatching(/(?:Avec le meilleur coup, ta position pouvait être|Le meilleur coup donnait une position|Le meilleur coup laissait ta position) un peu meilleure ; (?:ici|là), elle bascule et devient moins bonne\.$/)]);
  });

  it("avec les scores, une pièce défendue mais moins qu'attaquée tombe faute de défenseurs", () => {
    const text = replyExplanation("rnbqk2r/ppppppbp/6p1/4P3/6n1/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 0 1", "g4e5", undefined, { playedCp: -131, bestCp: 62 });
    expect(text?.split("\n")[0]).toBe("Nxe5 : le pion tombe. Trop d’attaquants pour ses défenseurs.");
  });

  it("avec les scores, une réponse sans capture dit « Il répond » puis la raison sans étiquette", () => {
    const text = replyExplanation("rnbqk2r/ppppppbp/6p1/4P3/6n1/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 0 1", "c7c6", undefined, { playedCp: -88, bestCp: 62 });
    const lines = text?.split("\n") ?? [];
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("Il répond c6.");
    expect(lines[1]).toMatch(/^Ton pion e5 reste attaqué/);
    expect(lines[2]).toMatch(/(?:Avec le meilleur coup, ta position pouvait être|Le meilleur coup donnait une position|Le meilleur coup laissait ta position) un peu meilleure ; (?:ici|là), elle devient un peu moins bonne\.$/);
  });

  it("avec les scores, une menace prolonge le coup dans la même phrase", () => {
    const text = replyExplanation("r4rk1/5ppp/8/8/4Q3/8/5PPP/6K1 b - - 0 1", "a8e8", undefined, { playedCp: -88, bestCp: 62 });
    expect(text?.split("\n")).toEqual([expect.stringMatching(/^Il joue Rae8 et (menace|vise|s’en prend à) ta dame e4\.$/), expect.stringMatching(/(?:Avec le meilleur coup, ta position pouvait être|Le meilleur coup donnait une position|Le meilleur coup laissait ta position) un peu meilleure ; (?:ici|là), elle devient un peu moins bonne\.$/)]);
  });

  it("ne cite pas de clouage quand la dame qui cloue peut être reprise par un cavalier", () => {
    expect(replyExplanation(QUEEN_TRADE_AFTER, "e4d4")).not.toContain("clouage");
  });
});
