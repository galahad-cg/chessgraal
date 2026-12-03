import { describe, expect, it } from "vitest";
import { blindExercise, blindSampled, blindVerdict } from "../lib/blindLine";
import { trainsAnswerKind } from "../lib/habitFocus";
import type { ReviewMove } from "../lib/types";

// Nc3-e4 attacks the queen d6 and the rook f6: the queen leaves, Nxf6+ wins the rook.
const fork = { fenBefore: "4k3/8/3q1r2/8/8/2N5/8/4K3 w - - 0 1", bestUci: "c3e4", uci: "a1a1", pv: ["c3e4", "d6d5", "e4f6"] } as ReviewMove;
const line: [{ uci: string; san: string }, { uci: string; san: string }] = [{ uci: "d6d5", san: "Qd5" }, { uci: "e4f6", san: "Nxf6+" }];

describe("blindExercise", () => {
  it("demande la suite quand la ligne va jusqu'au coup suivant et gagne du matériel", () => {
    expect(blindExercise(fork)).toBe(true);
    expect(trainsAnswerKind(fork, "visualize")).toBe(true);
  });

  it("se tait sur une ligne trop courte, et pour les problèmes", () => {
    expect(blindExercise({ ...fork, pv: ["c3e4", "d6d5"] })).toBe(false);
    expect(blindExercise({ ...fork, puzzle: {} as ReviewMove["puzzle"] })).toBe(false);
  });
});

describe("blindVerdict", () => {
  it("toute la ligne vue", () => {
    expect(blindVerdict(line, line)).toEqual({ correct: true, text: "Tu as vu toute la suite : Qd5, puis Nxf6+." });
  });

  it("dit où le calcul s'écarte", () => {
    expect(blindVerdict(line, [{ uci: "d6d7", san: "Qd7" }, { uci: "e4f6", san: "Nxf6+" }]).text).toBe("Sa meilleure réponse est Qd5 (pas Qd7), puis Nxf6+.");
    expect(blindVerdict(line, [line[0], { uci: "e4d6", san: "Nd6+" }]).text).toBe("Sa réponse Qd5, oui. Ensuite Nxf6+ (pas Nd6+).");
    expect(blindVerdict(line, []).text).toBe("La suite : Qd5, puis Nxf6+.");
  });
});

describe("blindSampled", () => {
  it("ne retient qu'environ une position sur trois, toujours la même pour une position donnée", () => {
    const fens = Array.from({ length: 60 }, (_, index) => `4k3/8/8/8/8/8/${index}P6/4K3 w - - 0 ${index}`);
    const kept = fens.filter((fenBefore) => blindSampled({ fenBefore })).length;
    expect(kept).toBeGreaterThan(10);
    expect(kept).toBeLessThan(30);
    expect(blindSampled({ fenBefore: fens[7] })).toBe(blindSampled({ fenBefore: fens[7] }));
    // Weak point: two positions out of three, including all those already retained.
    const often = fens.filter((fenBefore) => blindSampled({ fenBefore }, true));
    expect(often.length).toBeGreaterThan(kept);
    expect(fens.filter((fenBefore) => blindSampled({ fenBefore })).every((fenBefore) => often.includes(fenBefore))).toBe(true);
  });
});
