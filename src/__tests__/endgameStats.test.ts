import { computeEndgameStats, costliestEndgame, endgameCostLine, endgameTypeOf } from "../lib/endgameStats";
import type { PlayerGameSample } from "../lib/diagnostic";
import type { ReviewMove } from "../lib/types";

const ROOKS = "8/5pk1/6p1/8/8/6P1/5PK1/R6r w - - 0 40";
const BISHOP = "8/5pk1/6p1/8/8/6P1/5PK1/B7 w - - 0 40";

function endgameMove(ply: number, cpLoss: number, fenBefore: string, extra: Partial<ReviewMove> = {}) {
  const move = { ply, color: "w", cpLoss, fenBefore, uci: `a${ply}a1`, classification: cpLoss >= 100 ? "mistake" : "good", ...extra } as ReviewMove;
  return { move, phase: "endgame" as const };
}

const game = (fen: string, losses: number[]): PlayerGameSample => ({
  gameId: `g-${Math.random()}`, label: "g", color: "w", result: "loss", playedAt: null, analyzedAt: 0, timestamp: 0,
  moves: losses.map((loss, index) => endgameMove(41 + index * 2, loss, fen)),
});

describe("types de finale", () => {
  it("nomme le type d'après la pièce la plus lourde", () => {
    expect(endgameTypeOf(ROOKS)).toBe("rooks");
    expect(endgameTypeOf(BISHOP)).toBe("bishops");
    expect(endgameTypeOf("8/5pk1/6p1/8/8/6P1/5PK1/N6n w - - 0 40")).toBe("knights");
    expect(endgameTypeOf("8/5pk1/6p1/8/8/6P1/5PK1/N6b w - - 0 40")).toBe("minor");
    expect(endgameTypeOf("8/5pk1/6p1/8/8/6P1/5PK1/Q6r w - - 0 40")).toBe("queens");
    expect(endgameTypeOf("8/5pk1/6p1/8/8/6P1/5PK1/8 w - - 0 40")).toBe("pawns");
  });

  it("moyenne la perte en pions par partie, deux parties au moins par type", () => {
    const stats = computeEndgameStats([game(ROOKS, [100, 50]), game(ROOKS, [0, 150]), game(BISHOP, [400])]);
    expect(stats).toHaveLength(1);
    expect(stats[0]).toMatchObject({ type: "rooks", label: "Finale de tours", games: 2 });
    expect(stats[0].lossPawns).toBeCloseTo(1.5); // (1,5 + 1,5) / 2
    expect(stats[0].errorsPerGame).toBeCloseTo(1); // the losses of 100 and 150
    expect(stats[0].keys).toHaveLength(2);
  });

  it("écarte les mats et ne parle de coût qu'au-dessus du bruit", () => {
    const withMate = { ...game(ROOKS, [10]), moves: [endgameMove(41, 5000, ROOKS, { evalAfterMate: 3 }), endgameMove(43, 10, ROOKS)] };
    const [stat] = computeEndgameStats([withMate, withMate]);
    expect(stat.lossPawns).toBeCloseTo(0.1);
    expect(costliestEndgame([stat])).toBeNull();
    const [costly] = computeEndgameStats([game(ROOKS, [60]), game(ROOKS, [120])]);
    expect(costliestEndgame([costly])).toBe(costly);
    expect(endgameCostLine(costly)).toBe("Ta finale de tours te coûte 0,9 pion en moyenne");
  });
});
