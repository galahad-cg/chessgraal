import { Chess } from "chess.js";
import { costliestOpening, costliestTheoryExit, computeOpeningStats, openingCostLine, theoryExitLine, type PlayerGameSample } from "../lib/diagnostic";
import { loadOpeningTable } from "../lib/openings";
import type { GamePhase } from "../lib/phases";
import type { ReviewMove } from "../lib/types";

function playerMove(ply: number, cpLoss: number, phase: GamePhase = "opening", extra: Partial<ReviewMove> = {}) {
  const move = { ply, moveNumber: Math.ceil(ply / 2), color: "w", cpLoss, classification: cpLoss >= 100 ? "mistake" : "good", ...extra } as ReviewMove;
  return { move, phase };
}

function game(opening: string, losses: number[], extra: Partial<PlayerGameSample> = {}): PlayerGameSample {
  return {
    gameId: `${opening}-${Math.random()}`,
    label: opening,
    color: "w",
    result: "loss",
    playedAt: null,
    analyzedAt: 0,
    timestamp: 0,
    moves: losses.map((loss, index) => playerMove(index * 2 + 1, loss)),
    opening,
    ...extra,
  };
}

describe("perte moyenne par ouverture", () => {
  it("additionne les pertes des coups d'ouverture, en pions, moyennées sur les parties", () => {
    const [stat] = computeOpeningStats([game("Défense Philidor", [40, 20]), game("Défense Philidor", [100, 0])]);
    expect(stat.openingLossPawns).toBeCloseTo(0.8); // (0,6 + 1,0) / 2
  });

  it("ignore les coups hors ouverture et ceux où un mat est en jeu", () => {
    const withMate = { ...game("Italienne", [10]), moves: [playerMove(1, 10), playerMove(3, 9000, "opening", { evalAfterMate: 2 }), playerMove(41, 500, "middlegame")] };
    const [stat] = computeOpeningStats([withMate, withMate]);
    expect(stat.openingLossPawns).toBeCloseTo(0.1);
  });

  it("désigne l'ouverture la plus coûteuse, seulement au-dessus du bruit", () => {
    const stats = computeOpeningStats([
      game("Partie italienne", [10, 10]), game("Partie italienne", [0]),
      game("Défense Philidor", [80, 40]), game("Défense Philidor", [60, 20]),
    ]);
    expect(costliestOpening(stats)?.opening).toBe("Défense Philidor");
    expect(costliestOpening(computeOpeningStats([game("Partie italienne", [10]), game("Partie italienne", [5])]))).toBeNull();
    expect(costliestOpening([])).toBeNull();
  });

  it("formule la ligne au féminin ou au masculin selon l'ouverture, avec la virgule française", () => {
    const base = computeOpeningStats([game("Défense Philidor", [60]), game("Défense Philidor", [60])])[0];
    expect(openingCostLine(base)).toBe("Ta Défense Philidor te coûte 0,6 pion en moyenne");
    expect(openingCostLine({ ...base, opening: "Gambit Dame", openingLossPawns: 2.4 })).toBe("Ton Gambit Dame te coûte 2,4 pions en moyenne");
  });
});

describe("sortie de théorie fautive", () => {
  const blackGame = (exitClass: string): PlayerGameSample => {
    const chess = new Chess();
    const moves = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Qh4"].flatMap((san, index) => {
      const fenBefore = chess.fen();
      chess.move(san);
      const ply = index + 1;
      return ply % 2 === 0 ? [playerMove(ply, 0, "opening", { color: "b", fenBefore, fenAfter: chess.fen(), classification: ply === 6 ? exitClass : "good" } as Partial<ReviewMove>)] : [];
    });
    return { ...game("Partie italienne", []), color: "b", moves };
  };

  it("repère l'ouverture où ton premier coup hors théorie est une erreur, deux parties au moins", async () => {
    const table = await loadOpeningTable();
    const stat = costliestTheoryExit([blackGame("mistake"), blackGame("blunder"), blackGame("good")], table);
    expect(stat).toMatchObject({ opening: "Partie italienne", exits: 2, games: 3, moveNumber: 3 });
    expect(stat!.keys).toHaveLength(1); // same exit position in both faulty games
    expect(theoryExitLine(stat!)).toMatch(/^Ta Partie italienne : tu quittes la théorie par une erreur dans 2 parties sur 3, au coup 3\. Les variantes connues continuent par F/);
  });

  it("ne dit rien avec une seule sortie fautive", async () => {
    const table = await loadOpeningTable();
    expect(costliestTheoryExit([blackGame("mistake"), blackGame("good")], table)).toBeNull();
  });
});
