import { describe, expect, it } from "vitest";
import { parsePastedLine } from "../lib/linePgn";

describe("Ligne collée dans l'exploration", () => {
  it("un PGN donne les positions successives de sa ligne principale", () => {
    const parsed = parsePastedLine("1. e4 e5 2. Nf3 *");
    expect(parsed.kind).toBe("line");
    if (parsed.kind === "line") {
      expect(parsed.fens).toHaveLength(4);
      expect(parsed.fens[0]).toContain("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w");
      expect(parsed.fens[3]).toContain("5N2");
    }
  });
  it("les en-têtes, commentaires et variantes sont ignorés", () => {
    const parsed = parsePastedLine('[Event "x"]\n\n1. e4 {bon} e5 (1... c5) 2. Nf3 1-0');
    expect(parsed.kind === "line" && parsed.fens.length).toBe(4);
  });
  it("un PGN qui part d'une autre position la respecte", () => {
    const start = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const parsed = parsePastedLine(`[SetUp "1"]\n[FEN "${start}"]\n\n1. e4 Kd7 *`);
    expect(parsed.kind === "line" && parsed.fens[0]).toBe(start);
  });
  it("un FEN est reconnu comme une position, pas une ligne", () => {
    expect(parsePastedLine("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1").kind).toBe("fen");
  });
  it("le reste est invalide", () => {
    expect(parsePastedLine("").kind).toBe("invalid");
    expect(parsePastedLine("bonjour").kind).toBe("invalid");
    expect(parsePastedLine("1. e5").kind).toBe("invalid");
  });
});
