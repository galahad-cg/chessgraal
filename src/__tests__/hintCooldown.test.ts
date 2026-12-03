import { describe, expect, it } from "vitest";
import { hintWaitSeconds } from "../lib/hintCooldown";

const delays = [10, 15, 15, 25];

describe("délai de réflexion avant les indices", () => {
  it("fait attendre le délai du niveau, qui se réduit avec le temps écoulé", () => {
    expect(hintWaitSeconds(0, 0, false, delays)).toBe(10);
    expect(hintWaitSeconds(0, 3200, false, delays)).toBe(7);
    expect(hintWaitSeconds(1, 0, false, delays)).toBe(15);
    expect(hintWaitSeconds(3, 0, false, delays)).toBe(25);
  });

  it("se débloque une fois le délai écoulé", () => {
    expect(hintWaitSeconds(0, 10_000, false, delays)).toBe(0);
    expect(hintWaitSeconds(3, 40_000, false, delays)).toBe(0);
  });

  it("un coup faux lève l'attente tout de suite", () => {
    expect(hintWaitSeconds(2, 0, true, delays)).toBe(0);
  });

  it("borne le niveau aux délais connus", () => {
    expect(hintWaitSeconds(9, 0, false, delays)).toBe(25);
    expect(hintWaitSeconds(-1, 0, false, delays)).toBe(10);
  });
});
