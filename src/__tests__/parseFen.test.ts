import { describe, expect, it } from "vitest";
import { parseFen } from "../components/positionEditorData";

describe("parseFen", () => {
  it("accepts a legal position, even with the side to move in check", () => {
    expect(parseFen("4k3/8/8/8/8/8/4q3/4K3 w - - 0 1")).toHaveProperty("fen");
  });

  it("refuses a position where the side that has just moved leaves the opponent king attacked", () => {
    // Black king attacked by the queen while White is to move: Stockfish crashes on it.
    expect(parseFen("r1bq1b1r/ppp2kpp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R w KQ - 0 1")).toHaveProperty("error");
    expect(parseFen("r1bq1b1r/ppp2kpp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R b KQ - 0 1")).toHaveProperty("fen");
  });

  it("still refuses a missing king and pawns on the edge rows", () => {
    expect(parseFen("8/8/8/8/8/8/8/8 w - - 0 1")).toHaveProperty("error");
    expect(parseFen("4k3/8/8/8/8/8/8/PPPPK3 w - - 0 1")).toHaveProperty("error");
  });
});
