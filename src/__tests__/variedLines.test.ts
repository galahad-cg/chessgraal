import { describe, expect, it } from "vitest";
import { nodeAt, pickReply, variedLines, variedTree, type BookLine } from "../lib/openingBook";

const line = (name: string, moves: string): BookLine => ({ eco: "X00", name, moves: moves.split(" ") });
const book: BookLine[] = [
  line("Italian Game", "e4 e5 Nf3 Nc6 Bc4"),
  line("Sicilian Defense", "e4 c5 Nf3 d6"),
  line("Sicilian Defense: Najdorf Variation", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6"),
  line("French Defense", "e4 e6 d4 d5"),
  line("Scandinavian Defense", "e4 d5 exd5 Qxd5"),
  line("Owen Defense", "e4 b6 d4 Bb7"),
  line("Queen's Gambit Declined", "d4 d5 c4 e6"),
  line("Indian Defense", "d4 Nf6 c4 e6"),
  line("English Opening", "c4 e5 Nc3 Nf6"),
  line("Zukertort Opening", "Nf3 d5 g3 Nf6"),
  line("Bird Opening", "f4 d5 Nf3 Nf6"),
  line("Sokolsky Opening", "b4 e5 Bb2 Bxb4"),
  line("Larsen Opening", "b3 e5 Bb2 Nc6"),
  line("Ware Opening", "a4 e5 h3 Nf6"),
  line("Short line", "e4 c6"),
];
const italian = book.filter((entry) => entry.name === "Italian Game");

describe("variedLines", () => {
  it("with White keeps the first move and changes the reply", () => {
    const lines = variedLines(book, italian, "w");
    expect(lines.every((entry) => entry.moves[0] === "e4" && entry.moves[1] !== "e5")).toBe(true);
    expect(new Set(lines.map((entry) => entry.moves[1]))).toEqual(new Set(["c5", "e6", "d5", "b6"]));
  });

  it("with Black changes the first move", () => {
    const lines = variedLines(book, italian, "b");
    expect(lines.every((entry) => entry.moves[0] !== "e4")).toBe(true);
    expect(new Set(lines.map((entry) => entry.moves[0])).size).toBe(5);
  });

  it("keeps the most played alternatives only", () => {
    const lines = variedLines(book, italian, "b");
    expect(lines.some((entry) => entry.moves[0] === "d4")).toBe(true);
    expect(lines.some((entry) => entry.moves[0] === "a4")).toBe(false);
  });

  it("is empty without own lines", () => {
    expect(variedLines(book, [], "w")).toEqual([]);
    expect(variedTree(book, [], "w")).toBeNull();
  });
});

describe("variedTree", () => {
  it("draws the white player's reply evenly, never the same twice in a row", () => {
    const tree = variedTree(book, italian, "w")!;
    const afterE4 = nodeAt(tree, ["e4"])!;
    expect(afterE4.uniform).toBe(true);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i += 1) seen.add(pickReply(afterE4, Math.random, "c5")!.san);
    expect(seen.has("c5")).toBe(false);
    expect(seen.size).toBeGreaterThan(1);
  });

  it("draws the black player's opponent first move evenly", () => {
    const tree = variedTree(book, italian, "b")!;
    expect(tree.uniform).toBe(true);
    expect(pickReply(tree, () => 0, "d4")!.san).not.toBe("d4");
  });
});
