import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { TRAPS, expectedMove, lineSteps, loadTrapProgress, recordTrapResult, trapPositions, trapSteps, userMoveCount, numberedMove, paradeLine, userParity, variantLine } from "../lib/traps";

describe("pièges d'ouverture", () => {
  for (const trap of TRAPS) {
    it(`${trap.name} : la ligne est légale et finit comme annoncé`, () => {
      const chess = new Chess();
      for (const san of trap.moves) expect(() => chess.move(san), `${trap.id} : ${san}`).not.toThrow();
      if (trap.goal === "mat") expect(chess.isCheckmate()).toBe(true);
      // The faulty move is the opponent's, and the line ends on a move by the player.
      expect(trap.mistakePly % 2).not.toBe(userParity(trap));
      expect((trap.moves.length - 1) % 2).toBe(userParity(trap));
      expect(trap.moves[trap.mistakePly]).toBeTruthy();
      expect(trapPositions(trap)).toHaveLength(trap.moves.length + 1);
    });
  }

  // The drill compares the user's move with the line's text: a suffix or a capture sign that does not match refuses it.
  it("writes every playable line in the exact notation of chess.js", () => {
    for (const trap of TRAPS) {
      const lines = [trap.moves, ...(trap.variants ?? []).map((variant) => variantLine(trap, variant)), ...(trap.parades ?? []).map((parade) => paradeLine(trap, parade))];
      for (const line of lines) expect(lineSteps(line).map((step) => step.san), trap.id).toEqual([...line]);
    }
  });

  it("chaque variante de l'adversaire est légale, diffère de la ligne principale et finit comme annoncé", () => {
    const all = TRAPS.flatMap((trap) => (trap.variants ?? []).map((variant) => ({ trap, variant })));
    expect(all.length).toBeGreaterThan(20);
    for (const { trap, variant } of all) {
      const label = `${trap.id} @${variant.ply} ${variant.reply}`;
      // Only the opponent varies, and not before the first move nor after the end of the line.
      expect(variant.ply % 2, label).not.toBe(userParity(trap));
      expect(variant.ply, label).toBeLessThan(trap.moves.length);
      const line = variantLine(trap, variant);
      const steps = lineSteps(line); // throws if a move is illegal
      expect(steps[variant.ply].uci, label).not.toBe(trapSteps(trap)[variant.ply].uci);
      expect((line.length - 1) % 2, label).toBe(userParity(trap));
      expect(line.length, label).toBeGreaterThan(trap.mistakePly);
      const chess = new Chess();
      let last = null;
      for (const san of line) last = chess.move(san);
      if (trap.goal === "mat") expect(chess.isCheckmate(), label).toBe(true);
      if (trap.goal === "dame") expect(last?.captured, label).toBe("q");
      expect(trap.goal, `${label} : les gains de pièce ne varient pas`).not.toBe("piece");
    }
  });

  it("une variante change la ligne sans changer les coups déjà joués", () => {
    const berger = TRAPS.find((item) => item.id === "berger")!;
    const line = variantLine(berger, { ply: 5, reply: "Nge7" });
    expect(line.slice(0, 5)).toEqual(berger.moves.slice(0, 5));
    expect(line).toHaveLength(berger.moves.length);
    expect(userMoveCount(berger, line)).toBe(userMoveCount(berger));
    const legal = TRAPS.find((item) => item.id === "legal")!;
    expect(userMoveCount(legal, variantLine(legal, { ply: 9, reply: "Ne7", then: ["Bxf7#"] }))).toBe(userMoveCount(legal) - 1);
  });

  it("les pièges “dame” finissent sur la prise de la dame adverse", () => {
    const traps = TRAPS.filter((trap) => trap.goal === "dame");
    expect(traps.length).toBeGreaterThan(1);
    for (const trap of traps) {
      const chess = new Chess();
      for (const san of trap.moves.slice(0, -1)) chess.move(san);
      const opponent = trap.side === "w" ? "b" : "w";
      const hasQueen = () => chess.board().flat().some((piece) => piece?.type === "q" && piece.color === opponent);
      expect(hasQueen(), trap.id).toBe(true);
      expect(chess.move(trap.moves.at(-1)!).captured, trap.id).toBe("q");
      expect(hasQueen(), trap.id).toBe(false);
    }
  });

  it("le piège de Tarrasch laisse les Blancs gagnants en matériel", () => {
    const trap = TRAPS.find((item) => item.id === "tarrasch")!;
    const chess = new Chess();
    for (const san of trap.moves) chess.move(san);
    const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const;
    const balance = chess.board().flat().reduce((sum, piece) => (piece ? sum + (piece.color === "w" ? 1 : -1) * value[piece.type] : sum), 0);
    expect(balance).toBeGreaterThanOrEqual(3);
  });

  it("le piège de l’éléphant laisse les Noirs gagnants en matériel", () => {
    const trap = TRAPS.find((item) => item.id === "elephant")!;
    const chess = new Chess();
    for (const san of trap.moves) chess.move(san);
    const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const;
    const balance = chess.board().flat().reduce((sum, piece) => (piece ? sum + (piece.color === "w" ? 1 : -1) * value[piece.type] : sum), 0);
    expect(balance).toBeLessThanOrEqual(-2);
  });

  it("coup attendu : e2e4 au départ, rien une fois la ligne finie", () => {
    const trap = TRAPS[0];
    expect(expectedMove(trap, 0)).toMatchObject({ from: "e2", to: "e4", san: "e4" });
    expect(expectedMove(trap, trap.moves.length)).toBeNull();
    expect(userMoveCount(trap)).toBe(4);
    const blackburne = TRAPS.find((item) => item.id === "blackburne")!;
    expect(userMoveCount(blackburne)).toBe(7);
    expect(expectedMove(blackburne, 1)).toMatchObject({ from: "e7", to: "e5" });
  });

  it("la progression est gardée et les clés inconnues ignorées", () => {
    localStorage.clear();
    recordTrapResult("berger", true, 0);
    recordTrapResult("berger", false, 1);
    expect(loadTrapProgress().berger).toMatchObject({ clean: 1, played: 2 });
    localStorage.setItem("chessgraal-traps-v1", JSON.stringify({ inconnu: { clean: 1, played: 1, last: "" } }));
    expect(loadTrapProgress()).toEqual({});
  });

  it("chaque parade est légale, remplace le coup fautif et n'aboutit pas au but du piège", () => {
    const withParades = TRAPS.filter((trap) => trap.parades?.length);
    expect(withParades.length).toBeGreaterThan(0);
    for (const trap of withParades) {
      for (const parade of trap.parades!) {
        const label = `${trap.id} ${parade.reply}`;
        const line = paradeLine(trap, parade);
        lineSteps(line); // throws if a move is illegal
        expect(parade.reply, label).not.toBe(trap.moves[trap.mistakePly]);
        expect(parade.note, label).not.toBe("");
        const chess = new Chess();
        for (const san of line) chess.move(san);
        expect(chess.isCheckmate(), label).toBe(false);
      }
    }
  });

  it("numérote les coups : les Blancs avec un point, les Noirs avec des points de suspension", () => {
    expect(numberedMove(4, "Qh5")).toBe("3.Qh5");
    expect(numberedMove(5, "g6")).toBe("3…g6");
  });
});
