import { describe, expect, it } from "vitest";
import { canReadPower, needsPowerAdvice } from "../lib/powerState";

describe("power advice", () => {
  it("is dropped only when the device reports it is charging", async () => {
    expect(await needsPowerAdvice({ getBattery: async () => ({ charging: true }) })).toBe(false);
    expect(await needsPowerAdvice({ getBattery: async () => ({ charging: false }) })).toBe(true);
  });

  it("stays by default when nothing can be known", async () => {
    expect(await needsPowerAdvice({})).toBe(true);
    expect(await needsPowerAdvice({ getBattery: async () => { throw new Error("blocked"); } })).toBe(true);
    expect(canReadPower({})).toBe(false);
    expect(canReadPower({ getBattery: async () => ({ charging: true }) })).toBe(true);
  });
});
