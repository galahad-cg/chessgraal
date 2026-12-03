import { Chess } from "chess.js";
import { detectTacticalMotifs } from "../lib/tactical";
import type { EngineEval, ParsedGame } from "../lib/types";

const noEval = { scoreCp: 0, mate: null, pv: [], depth: 10 } as EngineEval;

function motifsFor(fenBefore: string, uci: string) {
  const chess = new Chess(fenBefore);
  const played = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const move = { fenBefore, fenAfter: chess.fen(), uci, san: played.san, color: played.color } as unknown as ParsedGame["moves"][number];
  return detectTacticalMotifs(move, noEval).map((motif) => motif.type);
}

describe("detectTacticalMotifs : enfilade", () => {
  it("détecte une dame devant une tour attaquées par une tour", () => {
    // Re1 targets the e5 queen; the e8 rook is behind it.
    expect(motifsFor("4r2k/8/8/4q3/8/8/8/R5K1 w - - 0 1", "a1e1")).toContain("skewer");
  });

  it("ne confond pas avec un clouage (pièce moins précieuse devant)", () => {
    // Rook e5 in front of the e8 queen: it is a pin, not a skewer.
    const types = motifsFor("4q2k/8/8/4r3/8/8/8/R5K1 w - - 0 1", "a1e1");
    expect(types).not.toContain("skewer");
    expect(types).toContain("pin");
  });

  it("ne signale rien quand une pièce alliée bloque la ligne", () => {
    expect(motifsFor("4r2k/8/8/4q3/4P3/8/8/R5K1 w - - 0 1", "a1e1")).not.toContain("skewer");
  });
});

describe("detectTacticalMotifs : découverte d'attaque", () => {
  it("détecte une tour qui vise une dame non défendue une fois le cavalier écarté", () => {
    expect(motifsFor("4k3/8/8/4q3/8/8/4N3/4RK2 w - - 0 1", "e2c3")).toContain("discovered-attack");
  });

  it("ne signale rien quand la cible est défendue et au moins aussi précieuse que l'attaquante", () => {
    expect(motifsFor("4k3/8/3p4/4r3/8/8/4N3/4R1K1 w - - 0 1", "e2c3")).not.toContain("discovered-attack");
  });

  it("ne signale rien quand la ligne était déjà ouverte avant le coup", () => {
    expect(motifsFor("4k3/8/8/4q3/8/2N5/8/4R1K1 w - - 0 1", "c3b5")).not.toContain("discovered-attack");
  });
});

describe("detectTacticalMotifs : pièce piégée", () => {
  it("détecte un cavalier a8 sans case de fuite sûre", () => {
    expect(motifsFor("n3k3/2p5/B7/P7/8/8/8/4K3 w - - 0 1", "a6b7")).toContain("trapped-piece");
  });

  it("ne signale rien quand le cavalier a une case de fuite sûre", () => {
    expect(motifsFor("n3k3/2p5/B7/8/8/8/8/4K3 w - - 0 1", "a6b7")).not.toContain("trapped-piece");
  });
});

describe("detectTacticalMotifs : mat du couloir", () => {
  it("détecte un mat du couloir réalisé", () => {
    expect(motifsFor("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a8")).toContain("back-rank-mate");
  });

  it("ne le signale pas quand le roi a une case de fuite", () => {
    expect(motifsFor("6k1/5pp1/7p/8/8/8/8/R5K1 w - - 0 1", "a1a8")).not.toContain("back-rank-mate");
  });

  it("détecte la menace créée en dégageant la tour", () => {
    expect(motifsFor("6k1/5ppp/8/N7/8/8/8/R5K1 w - - 0 1", "a5b3")).toContain("back-rank-threat");
  });

  it("ne signale pas de menace quand le roi a une case de fuite", () => {
    expect(motifsFor("6k1/5pp1/7p/N7/8/8/8/R5K1 w - - 0 1", "a5b3")).not.toContain("back-rank-threat");
  });
});

describe("detectTacticalMotifs : rappel (motifs qui doivent être trouvés)", () => {
  it("découverte d'attaque par un fou dégagé par un pion", () => {
    // Ba1 (defended by the king) behind the c3 pawn: c3-c4 opens the long diagonal towards the black queen on h8.
    expect(motifsFor("7q/8/8/8/8/2P5/8/BK5k w - - 0 1", "c3c4")).toContain("discovered-attack");
  });

  it("mat du couloir joué par une dame côté noir", () => {
    expect(motifsFor("q5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1", "a8a1")).toContain("back-rank-mate");
  });
});

describe("detectTacticalMotifs : cas réels validés à la main", () => {
  it("dame sans case de repli : Tc8 contre Dd8 (toute la 8e rangée est contrôlée)", () => {
    expect(motifsFor("rn1q3k/2R1b2p/4Q1pB/4Pp2/p2P1P2/P7/1P3P1P/2R3K1 w - - 1 28", "c7c8")).toContain("trapped-piece");
  });

  it("fou acculé : c5-c4 attaque Fb3 dont les cases de fuite sont couvertes par les pions", () => {
    expect(motifsFor("r2qkb1r/p3pppp/8/1ppp4/3PnB2/1BP2N2/PPQ1KPPP/3R4 b kq - 1 15", "c5c4")).toContain("trapped-piece");
  });

  it("cavalier coincé en h8 : Fg7 l'attaque et il ne peut sauter nulle part sans être pris", () => {
    expect(motifsFor("r2k1b1N/ppqnpB1p/2p2np1/5b2/5PP1/3P4/PP5P/RNBQK2R b KQ - 0 11", "f8g7")).toContain("trapped-piece");
  });

  it("attaque mutuelle : la tour attaquée peut prendre la première, ce n'est pas une menace", () => {
    expect(motifsFor("4k3/8/8/4r3/8/8/4N3/4R1K1 w - - 0 1", "e2c3")).not.toContain("discovered-attack");
  });
});

describe("detectTacticalMotifs : précision des motifs anciens", () => {
  it("ne signale pas un clouage sur un pion devant une pièce non royale", () => {
    expect(motifsFor("4k3/3n4/2p5/8/8/8/4B3/4K3 w - - 0 1", "e2b5")).not.toContain("pin");
  });

  it("signale un pion cloué contre le roi", () => {
    expect(motifsFor("4k3/3p4/8/8/8/8/4B3/4K3 w - - 0 1", "e2b5")).toContain("pin");
  });

  it("signale une fourchette de cavalier sur une tour non défendue", () => {
    expect(motifsFor("r3k3/8/4N3/8/8/8/8/4K3 w - - 0 1", "e6c7")).toContain("fork");
  });

  it("ne signale pas une fourchette parable par la prise du cavalier", () => {
    expect(motifsFor("r2qk3/8/4N3/8/8/8/8/4K3 w - - 0 1", "e6c7")).not.toContain("fork");
  });
});
