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

describe("parseFen: message by cause", () => {
  const error = (fen: string) => (parseFen(fen) as { error: string }).error;

  it("names the missing or extra king", () => {
    expect(error("4k3/8/8/8/8/8/8/8 w - - 0 1")).toMatch(/roi blanc|White king/);
    expect(error("8/8/8/8/8/8/8/4K3 w - - 0 1")).toMatch(/roi noir|Black king/);
    expect(error("4k3/8/8/8/8/8/8/4KK2 w - - 0 1")).toMatch(/plusieurs rois blancs|more than one White king/);
  });

  it("names the pawn on the edge rows and the side in check", () => {
    expect(error("4k3/8/8/8/8/8/8/PPPPK3 w - - 0 1")).toMatch(/pion|pawn/);
    expect(error("r1bq1b1r/ppp2kpp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R w KQ - 0 1")).toMatch(/roi noir.*échec|Black king is in check/);
  });
});
