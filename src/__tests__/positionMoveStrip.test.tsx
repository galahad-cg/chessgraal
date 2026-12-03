import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PositionMoveStrip } from "../components/PositionMoveStrip";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const AFTER_C5 = "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";

describe("PositionMoveStrip", () => {
  it("liste les coups en SAN, marque le coup courant et permet d'y revenir", () => {
    const onJump = vi.fn();
    render(<PositionMoveStrip fens={[START, AFTER_E4, AFTER_C5]} index={1} onJump={onJump} />);
    expect(screen.getByText("e4").getAttribute("aria-current")).toBe("true");
    expect(screen.getByText("c5").getAttribute("data-future")).toBe("true");
    fireEvent.click(screen.getByText("c5"));
    expect(onJump).toHaveBeenCalledWith(2);
  });

  it("n'affiche rien sans coup", () => {
    const { container } = render(<PositionMoveStrip fens={[START]} index={0} onJump={() => undefined} />);
    expect(container.querySelector(".position-moves")).toBeNull();
  });
});
