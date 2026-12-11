import { describe, expect, it } from "vitest";
import { acceptedMoves, drillItems, opponentMove, reachableTraps, retarget, roundOver, roundTree, startRound, varyRound } from "../lib/drill";
import { TRAPS } from "../lib/traps";
import { buildFamilies } from "../lib/openingBook";

const line = (name: string, moves: string) => ({ eco: "C50", name, moves: moves.split(" ") });
const families = buildFamilies([
  line("Italian Game", "e4 e5 Nf3 Nc6 Bc4 Bc5"),
  line("Sicilian Defense", "e4 c5 Nf3 d6 d4 cxd4"),
  line("French Defense", "e4 e6 d4 d5 Nc3 Nf6"),
  line("Queen's Gambit", "d4 d5 c4 e6 Nc3 Nf6"),
]);
const favorites = { openings: [{ color: "w" as const, family: "Italian Game", variation: null }], traps: [] };
const items = drillItems(favorites, families, {}, {}, 0);
const roundOf = (color: "w" | "b") => startRound(items.find((item) => item.color === color)!);

describe("varyRound", () => {
  it("keeps the round when the draw says so, or when the favourite is not an opening", () => {
    const round = roundOf("w");
    expect(varyRound(round, families, () => 0.9)).toBe(round);
  });

  it("with White: the opponent turns to another defence, and the user's moves stay accepted", () => {
    const varied = varyRound(roundOf("w"), families, () => 0.1);
    expect(varied.alt).toBeTruthy();
    expect(acceptedMoves(items, varied, [])).toContain("e4");
    const reply = opponentMove(varied, ["e4"], () => 0)!;
    expect(["c5", "e6"]).toContain(reply);
    expect(acceptedMoves(items, varied, ["e4", reply])).toContain(reply === "c5" ? "Nf3" : "d4");
    expect(retarget(items, varied, ["e4"])).toBe(varied);
    expect(roundOver(varied, ["e4", reply, "Nf3", "d6", "d4", "cxd4"])).toBe(true);
  });

  it("with Black: the opponent opens with another first move", () => {
    const varied = varyRound(roundOf("b"), families, () => 0.1);
    expect(roundTree(varied).children.map((child) => child.san)).toEqual(["d4"]);
    expect(opponentMove(varied, [], () => 0)).toBe("d4");
    expect(acceptedMoves(items, varied, ["d4"])).toContain("d5");
  });
});

describe("reachableTraps", () => {
  const fegatello = TRAPS.find((candidate) => candidate.id === "fegatello")!;
  const book = buildFamilies([
    line("Sicilian Defense", "e4 c5 Nf3 d6 d4 cxd4"),
    line("Italian Game", fegatello.moves.slice(0, fegatello.mistakePly).join(" ")),
  ]);
  const all = book.flatMap((family) => family.lines);
  const sicilian = book.find((family) => family.id === "Sicilian Defense")!;

  it("lists only the opening's own traps when the opponent follows it", () => {
    expect(reachableTraps(sicilian.lines, all, false).map((trap) => trap.id)).not.toContain("fegatello");
  });
  it("adds the traps of the openings the opponent turns to when he varies his play", () => {
    expect(reachableTraps(sicilian.lines, all, true).map((trap) => trap.id)).toContain("fegatello");
  });
});
