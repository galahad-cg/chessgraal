import { describe, expect, it } from "vitest";
import { refutationQuestion } from "./refutation";

describe("refutationQuestion", () => {
  // After Nc3??: the bishop takes the undefended knight.
  const fen = "4k3/8/8/8/1b6/2N5/P4PPP/5K2 b - - 1 1";

  it("propose la réfutation parmi trois leurres, une seule bonne réponse", () => {
    const question = refutationQuestion(fen, "b4c3")!;
    expect(question.choices).toHaveLength(4);
    expect(new Set(question.choices.slice(0, 3).map((choice) => choice.uci)).size).toBe(3);
    expect(question.choices[3]).toEqual({ text: "Un autre coup", correct: false });
    expect(question.choices.filter((choice) => choice.correct)).toEqual([{ text: "Fxc3", correct: true, uci: "b4c3" }]);
    expect(question.rule).toBe("À retenir : avant de valider, demande-toi ce qu’il peut prendre.");
  });

  it("n'offre pas en leurre une autre prise gagnante", () => {
    const question = refutationQuestion("4k3/8/8/8/1b5r/2N5/P4PP1/5K1R b - - 1 1", "b4c3")!;
    expect(question.choices.some((choice) => choice.uci === "h4h1")).toBe(false);
  });

  it("adapte la règle au mat et renonce à une réponse illégale", () => {
    expect(refutationQuestion(fen, "b4c3", true)?.rule).toMatch(/échecs qu’il pourra donner/);
    expect(refutationQuestion(fen, "e2e4")).toBeNull();
  });
});
