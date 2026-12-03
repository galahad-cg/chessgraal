import { describe, expect, it } from "vitest";
import { mateFadeMessage, mateFadeStart } from "../lib/mateFade";
import type { ReviewMove } from "../lib/types";

// Ra7 Kg8 Ra8#: mate in 2; with a king move in front (Kg6 Kg8 Ra7 Kh8 Ra8#), a mate in 3.
const mateInTwo = { fenBefore: "7k/8/6K1/8/8/8/8/R7 w - - 0 1", uci: "a1g1", evalBeforeMate: 2, pv: ["a1a7", "h8g8", "a7a8"] } as unknown as ReviewMove;
const mateInThree = { fenBefore: "7k/8/5K2/8/8/8/8/R7 w - - 0 40", uci: "a1b1", evalBeforeMate: 3, pv: ["f6g6", "h8g8", "a1a7", "g8h8", "a7a8"] } as unknown as ReviewMove;

describe("mateFadeStart", () => {
  it("la première fois, Galahad joue tout sauf le dernier coup du joueur", () => {
    const start = mateFadeStart(mateInThree, 0);
    expect(start).toMatchObject({ stepIndex: 2, expectedUci: "a7a8", lastUci: "g8h8", sans: ["Kg6", "Kg8", "Ra7", "Kh8"], mateLeft: 1 });
    expect(start?.fen.split(" ")[0]).toBe("7k/R7/6K1/8/8/8/8/8");
  });

  it("chaque réussite rend un coup de plus, jusqu'à la séquence entière", () => {
    expect(mateFadeStart(mateInThree, 1)).toMatchObject({ stepIndex: 1, expectedUci: "a1a7", mateLeft: 2 });
    expect(mateFadeStart(mateInThree, 2)).toBeNull();
    expect(mateFadeStart(mateInThree, 5)).toBeNull();
  });

  it("rien à estomper : mat en 1, ligne trop courte ou qui ne mate pas, répertoire", () => {
    expect(mateFadeStart({ ...mateInTwo, evalBeforeMate: 1 } as ReviewMove, 0)).toBeNull();
    expect(mateFadeStart({ ...mateInTwo, pv: ["a1a7", "h8g8"] } as ReviewMove, 0)).toBeNull();
    expect(mateFadeStart({ ...mateInTwo, pv: ["a1a7", "h8g8", "a7a6"] } as ReviewMove, 0)).toBeNull();
    expect(mateFadeStart({ ...mateInTwo, repertoire: true } as unknown as ReviewMove, 0)).toBeNull();
  });
});

describe("mateFadeMessage", () => {
  it("numérote la ligne jouée et dit ce qui reste à trouver", () => {
    expect(mateFadeMessage(mateInThree, mateFadeStart(mateInThree, 0)!)).toMatch(/^Mat en 3 : je joue les premiers coups \(40\. Kg6 Kg8 41\. Ra7 Kh8\)\. À toi de trouver le coup qui mate !/);
    expect(mateFadeMessage(mateInThree, mateFadeStart(mateInThree, 1)!)).toMatch(/\(40\. Kg6 Kg8\)\. À toi de trouver les 2 derniers !/);
  });
});
