import { describe, expect, it } from "vitest";
import { spreadOffsets } from "./BoardOverlays";

describe("spreadOffsets", () => {
  it("écarte de part et d'autre deux flèches parties de la même case dans la même direction", () => {
    const offsets = spreadOffsets([{ uci: "e7e5", rank: 0 }, { uci: "e7e6", rank: 1 }]);
    expect(offsets.get("e7e5")).toBeCloseTo(-0.11);
    expect(offsets.get("e7e6")).toBeCloseTo(0.11);
  });

  it("laisse en place les flèches seules, de directions différentes ou en L (cavalier)", () => {
    expect(spreadOffsets([{ uci: "e7e5", rank: 0 }, { uci: "d7d5", rank: 1 }, { uci: "b8c6", rank: 2 }, { uci: "b8a6", rank: 3 }]).size).toBe(0);
  });
});
