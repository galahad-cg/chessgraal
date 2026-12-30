import { describe, expect, it } from "vitest";
import { CARD_ROWS, cardPosition } from "../lib/cardPosition";

const FORK = "2r1r1k1/p6p/bp4pP/3q4/P1n3N1/8/5PP1/3QR1K1 w - - 0 1";

describe("cardPosition", () => {
  it("frames the opposing king, from the side to move", () => {
    const white = cardPosition(FORK)!;
    expect(white.move).toBeNull();
    expect(white.topLeftLight).toBe(true);
    expect(white.focus).toBe(6);
    expect(white.pieces.find(({ piece }) => piece === "bK")).toMatchObject({ col: 6, row: 0 });
    const black = cardPosition(FORK.replace(" w ", " b "))!;
    expect(black.pieces.find(({ piece }) => piece === "wK")).toMatchObject({ col: 1, row: 0 });
    for (const { row } of [...white.pieces, ...black.pieces]) expect(row).toBeLessThan(CARD_ROWS);
  });

  it("plays the solution and keeps it in the frame", () => {
    const { pieces, move } = cardPosition(FORK, "g4f6")!;
    expect(move).toMatchObject({ square: "f6", col: 5, row: 2, fromCol: 1, fromRow: 2 });
    expect(cardPosition(FORK, "g4f6")!.focus).toBe(5);
    expect(cardPosition(FORK, "g4f6")!.focusRow).toBe(3);
    expect(pieces.find(({ square }) => square === "f6")?.piece).toBe("wN");
    expect(pieces.some(({ square }) => square === "g4")).toBe(false);
    const low = cardPosition(FORK, "g1h2")!;
    expect(low.move!.row).toBeGreaterThanOrEqual(0);
    expect(low.move!.row).toBeLessThan(CARD_ROWS);
  });

  it("can be seen from the side that has just moved", () => {
    const e4 = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    expect(cardPosition(e4, "e2e4", "w")!.move).toMatchObject({ square: "e4", col: 4, fromRow: 2 });
    expect(cardPosition(e4, "e2e4", "b")!.move).toMatchObject({ square: "e4", col: 3, fromRow: -2 });
  });

  it("does not let an unreadable position or solution break the card", () => {
    expect(cardPosition("nonsense")).toBeNull();
    expect(cardPosition(FORK, "a1a8")?.move).toBeNull();
  });
});
