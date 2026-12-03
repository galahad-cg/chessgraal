import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { exerciseThemes } from "../lib/tacticThemes";
import type { ReviewMove } from "../lib/types";
import { whyQuestion } from "../lib/whyQuestion";

/** Mistake: an ignored threat (the d4 knight was attacked by the d8 rook). */
function ignoredThreat(): ReviewMove {
  const fenBefore = "3rk3/8/8/8/3N4/8/P7/4K3 w - - 0 1";
  const chess = new Chess(fenBefore);
  chess.move({ from: "a2", to: "a3" });
  return { fenBefore, fenAfter: chess.fen(), uci: "a2a3", bestUci: "d4f3", pv: ["d4f3"], refutationUci: "d8d4", cpLoss: 300, tacticalMotifs: [] } as unknown as ReviewMove;
}

describe("Coup défensif : le motif à retenir quand la faute ignorait une menace", () => {
  it("passe devant les autres motifs de la solution", () => {
    expect(exerciseThemes(ignoredThreat())[0]).toBe("defense");
  });

  it("est la bonne réponse de « Quel est le thème tactique ? »", () => {
    const question = whyQuestion(ignoredThreat());
    expect(question?.answer).toBe("Coup défensif");
    expect(question?.choices.filter((choice) => choice.correct)).toHaveLength(1);
  });
});
