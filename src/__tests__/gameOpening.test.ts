import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { gameOpening, openingMatchesQuery, sideErrors } from "../lib/gameOpening";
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

  it("gives the same opening from the text, a full replay or the analysed moves", async () => {
    const table = await loadOpeningTable();
    const pgn = "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6";
    const chess = new Chess();
    chess.loadPgn(pgn);
    const analysed = chess.history({ verbose: true }).map((move) => ({ fenAfter: move.after }));
    const found = gameOpening("test-text", pgn, table);
    expect(found?.name).toMatch(/Italian/);
    expect(gameOpening("test-long", "1. e2e4 e7e5 2. Ng1f3 Nb8c6 3. Bf1c4 Bf8c5 4. O-O Ng8f6 5. d2d3 d7d6", table)).toEqual(found);
    expect(gameOpening("test-analysed", "unused", table, analysed)).toEqual(found);
  });

  it("returns null for an unreadable game", async () => {
    const table = await loadOpeningTable();
    expect(gameOpening("test-broken", "not a pgn at all", table)).toBeNull();
  });
});

describe("openingMatchesQuery", () => {
  it("matches the name (any case, accents optional) and the ECO code", async () => {
    const table = await loadOpeningTable();
    const found = gameOpening("test-match", "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6", table);
    expect(openingMatchesQuery(found, "sicilian")).toBe(true);
    expect(openingMatchesQuery(found, "SICILIAN")).toBe(true);
    expect(openingMatchesQuery(found, found!.eco)).toBe(true);
    expect(openingMatchesQuery(found, "najdorf zzz")).toBe(false);
  });

  it("never matches an unknown opening or an empty query", async () => {
    const table = await loadOpeningTable();
    const found = gameOpening("test-match-2", "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6", table);
    expect(openingMatchesQuery(null, "sicilian")).toBe(false);
    expect(openingMatchesQuery(found, "  ")).toBe(false);
  });
});
