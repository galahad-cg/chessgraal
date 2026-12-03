import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useOpponentQuestion } from "../components/training/useOpponentQuestion";

describe("useOpponentQuestion : « Un autre coup »", () => {
  afterEach(() => vi.restoreAllMocks());

  it("montre la flèche du vrai coup quand on répond D", () => {
    // A low draw hides the real move (D) and does not skip the question.
    vi.spyOn(Math, "random").mockReturnValue(0.1);
    const fen = "4k3/8/8/8/1b6/2N5/P4PPP/4K3 w - - 0 1";
    let message = "";
    const props = (): Parameters<typeof useOpponentQuestion>[0] => ({
      move: { fenBefore: fen, color: "w" } as never, fen, inMateSequence: false, hintLevel: 0, message, checking: false, finished: false, showSolution: false,
      hasWrong: false, exploring: false, stepIndex: 0, showArrows: true, setMessage: (text) => { message = text; },
    });
    const { result, rerender } = renderHook(() => useOpponentQuestion(props()));
    const answer = result.current.question!.choices[3];
    expect(answer.correct).toBe(true);
    expect(result.current.reveal).toBeNull();
    act(() => result.current.answerQuestion(answer));
    rerender();
    expect(result.current.reveal).toEqual({ uci: "b4c3", correct: true });
  });
});
