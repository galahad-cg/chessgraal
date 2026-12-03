import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { flawLabel, flawSessionVerdict, flawStats, prepareFlawStats, recurringFlaw } from "../lib/recurringFlaw";
import type { ReviewMove } from "../lib/types";

const ISOLATED = "4k2r/r2b1p2/pN2pn2/1p2N1p1/3p3p/1P2PP2/1P4PP/R1R3K1 w k - 0 19";
const CASTLING = "r1bqk2r/pp2bppp/2np1n2/8/4P3/3B4/PPP1NPPP/RNBQK2R w KQkq - 4 7";

function reviewed(fen: string, uci: string, bestUci: string, moveNumber: number, extra: Partial<ReviewMove> = {}): ReviewMove {
  const chess = new Chess(fen);
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
  return {
    ply: moveNumber * 2, moveNumber, color: move.color, san: move.san, uci, fenBefore: fen, fenAfter: chess.fen(),
    evalBefore: 0, evalAfterForMover: -60, cpLoss: 60, classification: "inaccuracy", bestUci, pv: [bestUci], tacticalMotifs: [], ...extra,
  };
}

describe("flawStats", () => {
  const game = (...moves: ReviewMove[]) => ({ color: "w" as const, moves: moves.map((move) => ({ move })) });
  const isolated = () => reviewed(ISOLATED, "e3d4", "b6d7", 12);
  const castling = () => reviewed(CASTLING, "h1g1", "c2c4", 7);

  it("compte les parties touchées, pas les coups, et classe la famille la plus fréquente en tête", () => {
    const stats = flawStats([game(isolated(), isolated()), game(isolated(), castling()), game(castling()), game(isolated())]);
    expect(stats.map(({ label, games }) => [label, games])).toEqual([["Tes pions", 3], ["Ton roi", 2]]);
  });

  it("ignore un défaut vu dans une seule partie", () => {
    expect(flawStats([game(isolated(), isolated()), game()])).toEqual([]);
  });

  it("rend le même résultat quand les défauts ont été préparés par tranches", () => {
    const build = () => [game(isolated(), isolated()), game(isolated(), castling()), game(castling()), game(isolated()), game(castling(), castling())];
    const expected = flawStats(build());
    for (const parts of [1, 2, 3, 7]) {
      const samples = build();
      for (let part = 0; part < parts - 1; part++) prepareFlawStats(samples, part, parts);
      expect(flawStats(samples)).toEqual(expected);
    }
  });
});

describe("flawSessionVerdict", () => {
  const session = (id: string, held: number, planned: number, flaw = "Ton roi", status = "completed") => ({ id, status, planned, flaw, held });

  it("se tait sur une séance qui ne porte pas sur un défaut", () => {
    expect(flawSessionVerdict({ id: "a", status: "completed", planned: 10 }, [])).toBeNull();
  });

  it("annonce la première mesure", () => {
    const current = session("a", 2, 3);
    expect(flawSessionVerdict(current, [current])).toBe("Ton roi : 2 sur 3 du premier coup, sans indice. La prochaine séance dira si ce point recule.");
  });

  it("compare à la dernière séance terminée sur le même défaut, en proportion", () => {
    const current = session("a", 2, 3);
    const history = [current, session("b", 3, 3, "Tes pions"), session("c", 3, 3, "Ton roi", "abandoned"), session("d", 1, 3), session("e", 3, 3)];
    expect(flawSessionVerdict(current, history)).toBe("Ton roi : 2 sur 3 du premier coup, sans indice, contre 1 sur 3 la dernière fois. Ce point recule.");
    expect(flawSessionVerdict(session("a", 2, 4), [session("d", 3, 4)])).toContain("Ce point résiste encore.");
    expect(flawSessionVerdict(session("a", 2, 4), [session("d", 1, 2)])).toContain("Ce point n’a pas bougé.");
    expect(flawSessionVerdict(session("a", 3, 3), [session("d", 4, 4)])).toContain("Ce point tient.");
  });
});

describe("flawLabel", () => {
  it("nomme la famille du coup, ou rien pour une gaffe", () => {
    expect(flawLabel(reviewed(ISOLATED, "e3d4", "b6d7", 12))).toBe("Tes pions");
    expect(flawLabel(reviewed(CASTLING, "h1g1", "c2c4", 7))).toBe("Ton roi");
    expect(flawLabel(reviewed(ISOLATED, "e3d4", "b6d7", 12, { classification: "blunder" }))).toBeNull();
  });
});

describe("recurringFlaw", () => {
  it("nomme le défaut qui revient et les coups concernés", () => {
    const moves = [reviewed(ISOLATED, "e3d4", "b6d7", 12), reviewed(ISOLATED, "e3d4", "b6d7", 19)];
    expect(recurringFlaw(moves, "w")).toBe("Deux fois, aux coups 12 et 19, tu as abîmé tes pions. Avant de prendre ou de pousser, regarde la structure qui reste.");
  });

  it("se tait sur un défaut vu une seule fois, ou sur deux défauts différents", () => {
    expect(recurringFlaw([reviewed(ISOLATED, "e3d4", "b6d7", 12)], "w")).toBeNull();
    expect(recurringFlaw([reviewed(ISOLATED, "e3d4", "b6d7", 12), reviewed(CASTLING, "h1g1", "c2c4", 7)], "w")).toBeNull();
  });

  it("ne compte que le camp suivi", () => {
    const moves = [reviewed(ISOLATED, "e3d4", "b6d7", 12), reviewed(ISOLATED, "e3d4", "b6d7", 19)];
    expect(recurringFlaw(moves, "b")).toBeNull();
  });

  it("laisse de côté les gaffes et les coups qui laissent tomber du matériel", () => {
    const blunder = reviewed(ISOLATED, "e3d4", "b6d7", 12, { classification: "blunder" });
    const hanging = reviewed(ISOLATED, "e3d4", "b6d7", 14, { refutationUci: "f6d5" });
    const lost = reviewed(ISOLATED, "e3d4", "b6d7", 16, { refutationUci: "a7a8" });
    expect(recurringFlaw([blunder, reviewed(ISOLATED, "e3d4", "b6d7", 19)], "w")).toBeNull();
    expect(recurringFlaw([hanging, lost, reviewed(ISOLATED, "e3d4", "b6d7", 19)], "w")).toContain("aux coups 14, 16 et 19");
    const taken = reviewed(ISOLATED, "e3d4", "b6d7", 16, { refutationUci: "d7b5" });
    expect(recurringFlaw([{ ...taken, fenAfter: "4k2r/r2b1p2/pN2pn2/1P2N1p1/3P3p/5P2/1P4PP/R1R3K1 b k - 0 19" }, reviewed(ISOLATED, "e3d4", "b6d7", 19)], "w")).toBeNull();
  });
});
