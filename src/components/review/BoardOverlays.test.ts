import { describe, expect, it } from "vitest";
import { spreadOffsets } from "./BoardOverlays";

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
