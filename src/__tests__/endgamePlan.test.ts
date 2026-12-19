import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import data from "../data/endgames.json";
import { endgamePlan } from "../lib/endgamePlan";

describe("endgamePlan", () => {
  it("names the plan from the player's side", () => {
    expect(endgamePlan("7k/8/5K2/8/8/8/8/Q7 w - - 0 1", "win")).toMatch(/^Dame contre roi seul/);
    expect(endgamePlan("8/8/8/8/8/4k3/4r3/2K1Q3 w - - 0 1", "win")).toBeNull();
    expect(endgamePlan("8/8/8/4k3/8/8/4P3/4K3 w - - 0 1", "win")).toMatch(/^Roi et pion/);
    expect(endgamePlan("8/8/8/4k3/8/8/4P3/4K3 b - - 0 1", "draw")).toMatch(/^Roi contre pion/);
    expect(endgamePlan("8/8/8/8/8/1k6/P7/K7 b - - 0 1", "draw")).toMatch(/^Pion de tour/);
  });

  it("tells Lucena apart from a rook ending still to build", () => {
    expect(endgamePlan("1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1", "win")).toMatch(/^Position de Lucena/);
    expect(endgamePlan("8/8/3k4/8/8/4P3/r7/4K2R w - - 0 1", "win")).toMatch(/^Tour et pion contre tour/);
  });

  it("has a plan for every drill of the bank once its first move is played", () => {
    for (const drill of data as { id: string; goal: "win" | "draw"; fen: string; pv: string[] }[]) {
      const position = new Chess(drill.fen);
      for (const uci of drill.pv.slice(0, 2)) position.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      expect(endgamePlan(position.fen(), drill.goal), drill.id).toBeTruthy();
    }
  });
});
