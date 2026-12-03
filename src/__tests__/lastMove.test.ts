import { describe, it, expect } from "vitest";
import { LAST_MOVE_COLORS, checkSquareStyles, lastMoveFromFen, lastMoveSquareStyles, mergeSquareStyles } from "../lib/lastMove";

// After 1.e4: the white pawn is on e4.
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
// After 1.e4 e5: the black pawn is on e5.
const AFTER_E5 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";

describe("lastMoveFromFen", () => {
  it("retrouve le camp du coup d'après la pièce arrivée", () => {
    expect(lastMoveFromFen(AFTER_E4, "e2e4")).toEqual({ from: "e2", to: "e4", color: "w" });
    expect(lastMoveFromFen(AFTER_E5, "e7e5")).toEqual({ from: "e7", to: "e5", color: "b" });
  });

  it("gère le roque (le roi est sur la case d'arrivée) et la promotion", () => {
    expect(lastMoveFromFen("r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1", "e1g1")).toEqual({ from: "e1", to: "g1", color: "w" });
    expect(lastMoveFromFen("4k3/8/8/8/8/8/8/q3K3 w - - 0 1", "a2a1q")).toEqual({ from: "a2", to: "a1", color: "b" });
  });

  it("ne montre rien pour un coup absent, mal formé ou incohérent avec la position", () => {
    expect(lastMoveFromFen(AFTER_E4, undefined)).toBeNull();
    expect(lastMoveFromFen(AFTER_E4, null)).toBeNull();
    expect(lastMoveFromFen(AFTER_E4, "e2")).toBeNull();
    expect(lastMoveFromFen(AFTER_E4, "z9z9")).toBeNull();
    expect(lastMoveFromFen(AFTER_E4, "e2e5")).toBeNull();
    expect(lastMoveFromFen("start", "e2e4")).toBeNull();
  });
});

describe("lastMoveSquareStyles", () => {
  it("donne un contour de couleur différente aux Blancs et aux Noirs", () => {
    const white = lastMoveSquareStyles({ from: "e2", to: "e4", color: "w" });
    const black = lastMoveSquareStyles({ from: "e7", to: "e5", color: "b" });
    expect(Object.keys(white).sort()).toEqual(["e2", "e4"]);
    expect(white.e2.boxShadow).toContain(LAST_MOVE_COLORS.w);
    expect(white.e4.boxShadow).toContain(LAST_MOVE_COLORS.w);
    expect(black.e5.boxShadow).toContain(LAST_MOVE_COLORS.b);
    expect(LAST_MOVE_COLORS.w).not.toBe(LAST_MOVE_COLORS.b);
  });

  it("garde la même couleur et le même liseré sur une case claire et une case foncée", () => {
    const style = lastMoveSquareStyles({ from: "a1", to: "h1", color: "w" });
    expect(style.a1.boxShadow).toBe(style.h1.boxShadow);
    expect(style.a1.boxShadow).toContain("#ffffff");
    expect(style.a1.boxShadow).toContain("#0d1117");
  });

  it("ne produit aucun style sans dernier coup", () => {
    expect(lastMoveSquareStyles(null)).toEqual({});
  });
});

describe("mergeSquareStyles", () => {
  it("conserve le contour quand la case reçoit aussi un fond de sélection", () => {
    const outline = lastMoveSquareStyles({ from: "e2", to: "e4", color: "w" });
    const merged = mergeSquareStyles(outline, { e4: { background: "yellow" }, d5: { background: "grey" } });
    expect(merged.e4.boxShadow).toContain(LAST_MOVE_COLORS.w);
    expect(merged.e4.background).toBe("yellow");
    expect(merged.e2.boxShadow).toContain(LAST_MOVE_COLORS.w);
    expect(merged.d5.background).toBe("grey");
  });
});

describe("checkSquareStyles", () => {
  it("marque le roi du camp au trait quand il est en échec", () => {
    // After 1.e4 f6 2.Qh5+: the black king (e8) is in check.
    const styles = checkSquareStyles("rnbqkbnr/ppppp1pp/5p2/7Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2");
    expect(Object.keys(styles)).toEqual(["e8"]);
    expect(styles.e8.animation).toContain("check-glow");
  });

  it("ne marque rien sans échec ni sur une position illisible", () => {
    expect(checkSquareStyles("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")).toEqual({});
    expect(checkSquareStyles("pas une fen")).toEqual({});
  });
});
