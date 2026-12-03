import { EMPTY_FEN, START_FEN, availableCastling, buildFen, clearBoard, parseFenParts, setPiece } from "../lib/fenEditor";

describe("fenEditor", () => {
  it("relit puis reconstruit la position de départ à l'identique", () => {
    expect(buildFen(parseFenParts(START_FEN)!)).toBe(START_FEN);
  });

  it("accepte une FEN réduite au placement", () => {
    const parts = parseFenParts("8/8/8/8/8/8/8/4K2k")!;
    expect(parts.turn).toBe("w");
    expect(buildFen(parts)).toBe("8/8/8/8/8/8/8/4K2k w - - 0 1");
  });

  it("refuse un placement mal formé", () => {
    expect(parseFenParts("8/8/8")).toBeNull();
    expect(parseFenParts("9/8/8/8/8/8/8/8")).toBeNull();
    expect(parseFenParts("x7/8/8/8/8/8/8/8")).toBeNull();
  });

  it("pose et retire une pièce, en fusionnant les cases vides", () => {
    const withKing = setPiece(parseFenParts(EMPTY_FEN)!, "e1", "K");
    expect(buildFen(withKing)).toBe("8/8/8/8/8/8/8/4K3 w - - 0 1");
    expect(buildFen(setPiece(withKing, "e1", null))).toBe(EMPTY_FEN);
  });

  it("vide le plateau en gardant les deux rois à leur place", () => {
    expect(buildFen(clearBoard(parseFenParts(START_FEN)!))).toBe("4k3/8/8/8/8/8/8/4K3 w - - 0 1");
    expect(buildFen(clearBoard(parseFenParts("r5k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 0 1")!))).toBe("6k1/8/8/8/8/8/8/6K1 w - - 0 1");
  });

  it("remet les rois en e1 et e8 quand il en manque un", () => {
    expect(buildFen(clearBoard(parseFenParts(EMPTY_FEN)!))).toBe("4k3/8/8/8/8/8/8/4K3 w - - 0 1");
    expect(buildFen(clearBoard(parseFenParts("8/8/8/8/8/8/4k3/8 w - - 0 1")!))).toBe("4k3/8/8/8/8/8/8/4K3 w - - 0 1");
  });

  it("retire les droits de roque quand le roi ou la tour a quitté sa case", () => {
    const parts = setPiece(parseFenParts(START_FEN)!, "h1", null);
    expect(availableCastling(parts.board)).toBe("Qkq");
    expect(buildFen(parts)).toContain(" w Qkq ");
  });
});
