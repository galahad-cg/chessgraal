import { afterEach, describe, expect, it } from "vitest";
import { setActiveLanguage } from "../i18n";
import { resetPicks } from "../lib/hints/core";
import { turningPoint, turningPointText } from "../lib/turningPoint";
import type { MoveClass, ReviewMove } from "../lib/types";

afterEach(() => { setActiveLanguage("fr"); resetPicks(); });

function move(over: Partial<ReviewMove> & { ply: number; classification: MoveClass; evalBefore: number; evalAfterForMover: number }): ReviewMove {
  return {
    moveNumber: Math.ceil(over.ply / 2),
    color: over.ply % 2 ? "w" : "b",
    san: "Nf3",
    uci: "g1f3",
    fenBefore: "",
    fenAfter: "",
    cpLoss: 0,
    pv: [],
    tacticalMotifs: [],
    ...over,
  } as ReviewMove;
}

const calm = (ply: number) => move({ ply, classification: "good", evalBefore: 20, evalAfterForMover: 20 });

describe("turningPoint : le coup qui a changé la partie", () => {
  it("désigne l'erreur la plus coûteuse du joueur suivi, pas celle de l'adversaire", () => {
    const moves = [
      calm(1),
      move({ ply: 2, classification: "blunder", evalBefore: 0, evalAfterForMover: -900 }),
      move({ ply: 3, classification: "mistake", evalBefore: 100, evalAfterForMover: -300, san: "Bxh7", bestSan: "Nc3", bestUci: "b1c3" }),
      move({ ply: 5, classification: "blunder", evalBefore: 20, evalAfterForMover: -800, san: "Qxb7", bestSan: "O-O", bestUci: "e1g1" }),
    ];
    expect(turningPoint(moves, "w")?.ply).toBe(5);
    expect(turningPoint(moves, "b")?.ply).toBe(2);
  });

  it("ne dit rien d'une partie sans erreur qui fasse perdre deux crans", () => {
    const moves = [
      calm(1),
      move({ ply: 3, classification: "inaccuracy", evalBefore: 20, evalAfterForMover: -80 }),
      // mistake, but an already winning position that stays so: only one notch lost.
      move({ ply: 5, classification: "mistake", evalBefore: 800, evalAfterForMover: 350 }),
    ];
    expect(turningPoint(moves, "w")).toBeNull();
    expect(turningPointText(moves, "w")).toBeNull();
  });

  it("traite un mat annoncé comme un score extrême, pas comme des centipions", () => {
    const missedMate = move({ ply: 1, classification: "blunder", evalBefore: 0, evalBeforeMate: 2, evalAfterForMover: 0, evalAfterMate: null });
    expect(turningPoint([missedMate], "w")?.ply).toBe(1);
    // The opponent has a mate after the move (mate > 0 from the new side to move's point of view).
    const allowsMate = move({ ply: 1, classification: "blunder", evalBefore: 20, evalAfterForMover: 0, evalAfterMate: 3 });
    expect(turningPoint([allowsMate], "w")?.ply).toBe(1);
  });

  it("nomme le coup joué, le meilleur coup et la bascule, dans les deux langues, sans chiffre moteur", () => {
    const moves = [move({ ply: 29, classification: "blunder", evalBefore: 20, evalAfterForMover: -800, san: "Nxd5", bestSan: "Qe2", bestUci: "d1e2" })];
    setActiveLanguage("fr");
    const fr = turningPointText(moves, "w")!;
    expect(fr).toMatch(/^Le tournant de ta partie : 15\. Cxd5, au lieu de 15\. De2\./);
    expect(fr).toMatch(/Avec le meilleur coup, ta position pouvait être égale ; ici, elle bascule et devient perdue\./);
    setActiveLanguage("en");
    const en = turningPointText(moves, "w")!;
    expect(en).toMatch(/^The turning point of your game: 15\. Nxd5, instead of 15\. Qe2\./);
    expect(en).toMatch(/it flips and becomes lost/);
    expect(fr + en).not.toMatch(/[+-]?\d+[,.]\d|centipion|centipawn/i);
  });

  it("note les Noirs avec des points de suspension et se passe du meilleur coup s'il est inconnu", () => {
    const text = turningPointText([move({ ply: 30, classification: "blunder", evalBefore: 20, evalAfterForMover: -800, san: "Nf6" })], "b")!;
    expect(text).toMatch(/^Le tournant de ta partie : 15… Cf6\. Avec le meilleur coup/);
  });
});
