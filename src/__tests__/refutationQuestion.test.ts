import { describe, expect, it } from "vitest";
import { refutationQuestion } from "../lib/hints/refutation";

describe("refutationQuestion", () => {
  it("ne pose pas de question quand la réponse est une simple parade d'échec", () => {
    // Bb4+: c3, Nc3, Bd2, Qd2… all parry the check.
    expect(refutationQuestion("rnbqk1nr/pppp1ppp/8/4p3/1b2P3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3", "b1c3")).toBeNull();
  });

  it("garde la question quand la réponse prend une pièce", () => {
    const question = refutationQuestion("rnbqkbnr/ppp2ppp/8/3pp3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3", "e4d5");
    expect(question?.choices.filter((choice) => choice.correct)).toHaveLength(1);
  });
});
