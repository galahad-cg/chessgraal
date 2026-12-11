import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CoachSays from "../components/training/CoachSays";
import { useMateReaction } from "../hooks/useMateReaction";

// Black to move and mated by the queen on g7: White mated.
const MATED_BLACK_KING_ONLY = "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1";

function Probe({ fen, color }: { fen: string; color: "w" | "b" }) {
  const reaction = useMateReaction(true, fen, color);
  return <CoachSays text="Échec et mat !" reaction={reaction} />;
}

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Galahad réagit au mat dans les ateliers (CoachSays)", () => {
  it.each([
    ["w", "won"],
    ["b", "mated"],
  ] as const)("mat sur le roi noir, joueur %s → %s", async (color, state) => {
    vi.useFakeTimers();
    const { container } = render(<Probe fen={MATED_BLACK_KING_ONLY} color={color} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(container.querySelector(".coach-avatar")?.getAttribute("data-life")).toBe(state);
  });

  it("sans réaction, aucun état de vie", async () => {
    vi.useFakeTimers();
    const { container } = render(<CoachSays text="Bien joué." />);
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(container.querySelector(".coach-avatar")?.getAttribute("data-life")).toBeNull();
  });
});
