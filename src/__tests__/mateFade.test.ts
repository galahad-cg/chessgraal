import { describe, expect, it } from "vitest";
import { mateFadeMessage, mateFadeStart } from "../lib/mateFade";
import type { ReviewMove } from "../lib/types";

// Mates in 2 and 3 with one rook, a two-rook ladder (mate in 5), and the same after two king moves (line in 7).
const mateInTwo = { fenBefore: "7k/8/6K1/8/8/8/8/R7 w - - 0 1", uci: "a1g1", evalBeforeMate: 2, pv: ["a1a7", "h8g8", "a7a8"] } as unknown as ReviewMove;
const mateInThree = { fenBefore: "7k/8/5K2/8/8/8/8/R7 w - - 0 40", uci: "a1b1", evalBeforeMate: 3, pv: ["f6g6", "h8g8", "a1a7", "g8h8", "a7a8"] } as unknown as ReviewMove;
const mateInFive = { fenBefore: "8/8/3k4/8/8/8/8/RR4K1 w - - 0 40", uci: "g1f1", evalBeforeMate: 5, pv: ["b1b5", "d6c6", "b5h5", "c6d6", "a1a6", "d6e7", "h5h7", "e7f8", "a6a8"] } as unknown as ReviewMove;
const mateInSeven = { ...mateInFive, evalBeforeMate: 7, pv: ["g1g2", "d6d5", "g2g1", "d5d6", ...mateInFive.pv!] } as ReviewMove;

describe("mateFadeStart", () => {
  it("un mat jusqu'à 5 coups se joue en entier dès la première fois", () => {
    expect(mateFadeStart(mateInTwo, 0)).toBeNull();
    expect(mateFadeStart(mateInThree, 0)).toBeNull();
    expect(mateFadeStart(mateInFive, 0)).toBeNull();
  });

  it("un mat plus long laisse les 5 derniers coups au joueur la première fois", () => {
    const start = mateFadeStart(mateInSeven, 0);
    expect(start).toMatchObject({ stepIndex: 2, expectedUci: "b1b5", lastUci: "d5d6", sans: ["Kg2", "Kd5", "Kg1", "Kd6"], mateLeft: 5 });
    expect(start?.fen.split(" ")[0]).toBe("8/8/3k4/8/8/8/8/RR4K1");
  });

  it("chaque réussite rend un coup de plus, jusqu'à la séquence entière", () => {
    expect(mateFadeStart(mateInSeven, 1)).toMatchObject({ stepIndex: 1, expectedUci: "g2g1", mateLeft: 6 });
    expect(mateFadeStart(mateInSeven, 2)).toBeNull();
    expect(mateFadeStart(mateInSeven, 5)).toBeNull();
  });

  it("rien à estomper : ligne trop courte ou qui ne mate pas, répertoire", () => {
    expect(mateFadeStart({ ...mateInSeven, pv: mateInSeven.pv!.slice(0, 12) } as ReviewMove, 0)).toBeNull();
    expect(mateFadeStart({ ...mateInSeven, pv: [...mateInSeven.pv!.slice(0, 12), "a6a7"] } as ReviewMove, 0)).toBeNull();
    expect(mateFadeStart({ ...mateInSeven, repertoire: true } as unknown as ReviewMove, 0)).toBeNull();
  });
});

describe("mateFadeMessage", () => {
  it("numérote la ligne jouée et dit ce qui reste à trouver", () => {
    expect(mateFadeMessage(mateInSeven, mateFadeStart(mateInSeven, 0)!)).toBe("J’ai joué le début (40. Kg2 Kd5 41. Kg1 Kd6). Trouve la suite !");
    expect(mateFadeMessage(mateInSeven, mateFadeStart(mateInSeven, 1)!)).toBe("J’ai joué le début (40. Kg2 Kd5). Trouve la suite !");
  });
});
