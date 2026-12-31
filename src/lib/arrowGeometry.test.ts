import { describe, expect, it } from "vitest";
import { avoidOverlaps, labelShifts, spreadOffsets, arrowLine, arrowShape, arrowTrack, growingArrow, squareCenter } from "./arrowGeometry";

describe("spreadOffsets", () => {
  it("écarte de part et d'autre deux flèches parties de la même case dans la même direction", () => {
    const offsets = spreadOffsets([{ uci: "e7e5", rank: 0 }, { uci: "e7e6", rank: 1 }]);
    expect(offsets.get("e7e5")).toBeCloseTo(-0.11);
    expect(offsets.get("e7e6")).toBeCloseTo(0.11);
  });

  it("décale chacune à sa droite deux flèches opposées parties de la même case (Tc5→c3 et Tc5→c8)", () => {
    const offsets = spreadOffsets([{ uci: "c5c3", rank: 1 }, { uci: "c5c8", rank: 1 }, { uci: "b5b6", rank: 1 }]);
    expect(offsets.get("c5c3")).toBeCloseTo(0.22 / 3);
    expect(offsets.get("c5c8")).toBeCloseTo(0.22 / 3);
    expect(offsets.has("b5b6")).toBe(false);
  });

  it("range chaque sens d'un côté de l'axe quand plusieurs flèches opposées partent de la même case", () => {
    const offsets = spreadOffsets([{ uci: "d4d5", rank: 0 }, { uci: "d4d7", rank: 1 }, { uci: "d4d3", rank: 0 }, { uci: "d4d1", rank: 1 }]);
    expect(offsets.get("d4d5")).toBeCloseTo(0.22 / 3);
    expect(offsets.get("d4d7")).toBeCloseTo(0.22 / 3 + 0.22);
    expect(offsets.get("d4d3")).toBeCloseTo(0.22 / 3);
    expect(offsets.get("d4d1")).toBeCloseTo(0.22 / 3 + 0.22);
  });

  it("laisse en place les flèches seules, de directions différentes ou en L (cavalier)", () => {
    expect(spreadOffsets([{ uci: "e7e5", rank: 0 }, { uci: "d7d5", rank: 1 }, { uci: "b8c6", rank: 2 }, { uci: "b8a6", rank: 3 }]).size).toBe(0);
  });
});

describe("avoidOverlaps", () => {
  it("fait prendre au cavalier son autre trajet quand la fin de son L longe la flèche d'une autre pièce", () => {
    // Qf3-b3 runs along the 3rd rank, Nb1-c3 (vertical first) would end on that same rank.
    const { bend, offsets } = avoidOverlaps(["f3b3", "b1c3"]);
    expect([...bend]).toEqual(["b1c3"]);
    expect(offsets.size).toBe(0);
  });

  it("écarte deux flèches droites de pièces différentes sur la même ligne", () => {
    const { bend, offsets } = avoidOverlaps(["a1a5", "a3a8"]);
    expect(bend.size).toBe(0);
    expect(offsets.get("a1a5")).toBeCloseTo(-0.11);
    expect(offsets.get("a3a8")).toBeCloseTo(0.11);
    // Opposite directions: each one to its own right, hence on opposite sides.
    const opposed = avoidOverlaps(["a1a5", "a8a3"]);
    expect(opposed.offsets.get("a1a5")).toBeCloseTo(0.11);
    expect(opposed.offsets.get("a8a3")).toBeCloseTo(0.11);
  });

  it("ne touche pas aux flèches qui se croisent, ni à celles du même départ (spreadOffsets)", () => {
    expect(avoidOverlaps(["f3b3", "b1b2"]).offsets.size).toBe(0);
    expect(avoidOverlaps(["e7e6", "e7e5"]).offsets.size).toBe(0);
    expect(avoidOverlaps(["d4d7", "g8f6"]).bend.size).toBe(0);
  });
});

describe("labelShifts", () => {
  it("leaves letters in place when two arrows stop around the same square from different sides", () => {
    expect(labelShifts([{ uci: "c4d5" }, { uci: "c3d5" }], 1)).toEqual([0, 0]);
  });

  it("steps the second letter back when both arrows come from the same side", () => {
    const [first, second] = labelShifts([{ uci: "c4d5" }, { uci: "b3d5" }], 1);
    expect(first).toBe(0);
    expect(second).toBeGreaterThan(0.45);
  });

  it("leaves letters in place when their arrows do not meet", () => {
    expect(labelShifts([{ uci: "c4d5" }, { uci: "g8f6" }], 1)).toEqual([0, 0]);
  });
});

describe("shape of an arrow", () => {
  const line = (uci: string) => arrowLine(squareCenter(uci.slice(0, 2), "white"), squareCenter(uci.slice(2, 4), "white"), 0);
  const numbers = (uci: string) => arrowShape(line(uci), 0.2).split(/[ ,]/).map(Number);

  it("starts at the edge of the piece and stops before the centre of its square", () => {
    const track = arrowTrack(line("a1a8"), 0.2);
    expect(track[0].y).toBeCloseTo(7.5 - 0.36);
    expect(track[track.length - 1].y).toBeCloseTo(0.5 + 0.14);
  });

  it("keeps a line behind the head of a one-square arrow, and draws every direction", () => {
    const track = arrowTrack(line("e2e3"), 0.2);
    expect(track[0].y).toBeGreaterThan(track[track.length - 2].y);
    for (const uci of ["e2e3", "a1h8", "g1f3", "b1a3", "h5d1"]) expect(numbers(uci).every(Number.isFinite)).toBe(true);
  });

  it("grows from nothing to the whole arrow, never further than its square", () => {
    for (const uci of ["e2e3", "a1h8", "g1f3", "b1a3", "h5d1"]) {
      expect(growingArrow(line(uci), 0.2, 0)).toBe("");
      expect(growingArrow(line(uci), 0.2, 1)).toBe(arrowShape(line(uci), 0.2));
      for (const progress of [0.001, 0.1, 0.5, 0.9, 0.999]) {
        expect(growingArrow(line(uci), 0.2, progress).split(/[ ,]/).map(Number).every((n) => n > 0 && n < 8)).toBe(true);
      }
    }
  });
});
