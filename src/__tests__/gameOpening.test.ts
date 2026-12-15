import { describe, expect, it } from "vitest";
import { gameOpening, sideErrors } from "../lib/gameOpening";
import { loadOpeningTable } from "../lib/openings";

describe("sideErrors", () => {
  const moves = [
    { color: "w" as const, classification: "blunder" },
    { color: "b" as const, classification: "mistake" },
    { color: "w" as const, classification: "mistake" },
    { color: "w" as const, classification: "inaccuracy" },
    { color: "w" as const, classification: "best" },
    { color: "b" as const, classification: "blunder" },
  ];

  it("counts blunders and mistakes of one side only", () => {
    expect(sideErrors(moves, "w")).toEqual({ blunders: 1, mistakes: 1 });
    expect(sideErrors(moves, "b")).toEqual({ blunders: 1, mistakes: 1 });
  });

  it("is zero without moves", () => {
    expect(sideErrors([], "w")).toEqual({ blunders: 0, mistakes: 0 });
  });
});

describe("gameOpening", () => {
  it("recognises the opening from the moves, and keeps the answer", async () => {
    const table = await loadOpeningTable();
    const found = gameOpening("test-sicilian", "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6", table);
    expect(found?.name).toMatch(/Sicilian/);
    expect(found?.eco).toMatch(/^B/);
    expect(gameOpening("test-sicilian", "garbage", table)).toBe(found);
  });

  it("returns null for an unreadable game", async () => {
    const table = await loadOpeningTable();
    expect(gameOpening("test-broken", "not a pgn at all", table)).toBeNull();
  });
});
