import { describe, expect, it } from "vitest";
import { candidateExercise, forcingMoves } from "../lib/candidateMoves";
import { trainsAnswerKind } from "../lib/habitFocus";
import type { ReviewMove } from "../lib/types";

const position = (fenBefore: string, bestUci: string, patch: Partial<ReviewMove> = {}) => ({ fenBefore, bestUci, uci: "a1a1", ...patch }) as ReviewMove;
// Rxd4 takes the queen, Ra8+ gives check: two forced moves, the solution is one of them.
const twoForcing = "4k3/8/8/8/3q4/8/8/R2RK3 w - - 0 1";

describe("forcingMoves", () => {
  it("liste les échecs et les prises du camp au trait", () => {
    expect(forcingMoves(twoForcing).map((move) => move.uci).sort()).toEqual(["a1a8", "d1d4"]);
  });
});

describe("candidateExercise", () => {
  it("pose la question quand la solution est un échec ou une prise", () => {
    expect(candidateExercise(position(twoForcing, "d1d4"))?.length).toBe(2);
    expect(trainsAnswerKind(position(twoForcing, "a1a8"), "candidates")).toBe(true);
    // Taking the hanging queen is the signal question's job: the arrows are not asked then.
    expect(trainsAnswerKind(position(twoForcing, "d1d4"), "candidates")).toBe(false);
  });

  it("se tait quand la solution est un coup calme ou qu'il n'y a qu'un coup forcé", () => {
    // Nc3-e4: a fork, but neither a check nor a capture.
    expect(candidateExercise(position("4k3/8/3q1r2/8/8/2N5/8/4K3 w - - 0 1", "c3e4"))).toBeNull();
    expect(candidateExercise(position("4k3/8/8/8/3q4/8/8/3RK3 w - - 0 1", "d1d4"))).toBeNull();
  });

  it("se tait quand le camp au trait est en échec : la question est la parade", () => {
    // Nxe4 or Bxe4 takes the queen that checks along the e file: two captures, but the king must parry.
    expect(candidateExercise(position("4k3/8/8/8/4q3/6N1/8/1B2K3 w - - 0 1", "b1e4"))).toBeNull();
  });

  it("écarte les problèmes, finales et positions de répertoire", () => {
    expect(candidateExercise(position(twoForcing, "d1d4", { puzzle: {} as ReviewMove["puzzle"] }))).toBeNull();
  });
});
