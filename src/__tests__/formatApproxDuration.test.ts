import { describe, expect, it } from "vitest";
import { formatApproxDuration } from "../lib/numbers";

describe("formatApproxDuration", () => {
  it("rounds minutes, then hours, and never shows less than a minute", () => {
    expect(formatApproxDuration(5000, "fr")).toBe("environ 1 min");
    expect(formatApproxDuration(18 * 60000, "en")).toBe("about 18 min");
    expect(formatApproxDuration(83 * 60000, "fr")).toBe("environ 1 h 25");
    expect(formatApproxDuration(120 * 60000, "en")).toBe("about 2 h");
    expect(formatApproxDuration(500 * 60000, "fr")).toBe("environ 8 h 30");
  });
});
