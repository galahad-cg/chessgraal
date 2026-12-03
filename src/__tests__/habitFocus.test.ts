import { describe, expect, it } from "vitest";
import { trainsAnswerKind } from "../lib/habitFocus";
import type { ReviewMove } from "../lib/types";

const position = (fenBefore: string, patch: Partial<ReviewMove> = {}) => ({ fenBefore, ...patch }) as ReviewMove;
// The b4 bishop threatens the pinned c3 knight: a winning capture to see.
const capture = "4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1";

describe("trainsAnswerKind", () => {
  it("reconnaît le type de menace de la position", () => {
    expect(trainsAnswerKind(position(capture), "capture")).toBe(true);
    expect(trainsAnswerKind(position(capture), "mate")).toBe(false);
  });

  it("réfutation : le coup de la partie en avait une ; prédiction : la ligne a une réponse adverse", () => {
    expect(trainsAnswerKind(position(capture, { refutationUci: "b4c3" }), "refutation")).toBe(true);
    expect(trainsAnswerKind(position(capture), "refutation")).toBe(false);
    expect(trainsAnswerKind(position(capture, { pv: ["a2a3", "b4c3"] }), "predict")).toBe(true);
    expect(trainsAnswerKind(position(capture, { pv: ["a2a3"] }), "predict")).toBe(false);
  });

  it("écarte les problèmes, finales et positions de répertoire, qui ne posent pas ces questions", () => {
    expect(trainsAnswerKind(position(capture, { refutationUci: "b4c3", puzzle: {} as ReviewMove["puzzle"] }), "refutation")).toBe(false);
  });
});
