import { describe, expect, it } from "vitest";
import { soundKindForMove } from "../lib/boardSound";

describe("soundKindForMove", () => {
  it("distingue petit et grand roque", () => {
    expect(soundKindForMove("O-O")).toBe("castle");
    expect(soundKindForMove("O-O-O")).toBe("castleLong");
  });

  it("donne la priorité à l'échec et au mat sur le roque", () => {
    expect(soundKindForMove("O-O+")).toBe("check");
    expect(soundKindForMove("O-O-O#")).toBe("mate");
  });

  it("garde déplacement et prise", () => {
    expect(soundKindForMove("Nf3")).toBe("move");
    expect(soundKindForMove("exd5")).toBe("capture");
    expect(soundKindForMove("e5", true)).toBe("capture");
  });
});
