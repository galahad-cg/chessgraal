import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PositionMoveStrip } from "../components/PositionMoveStrip";
import { moveKey } from "../lib/positionSession";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const AFTER_C5 = "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";

describe("PositionMoveStrip", () => {
  it("liste les coups en SAN, marque le coup courant et permet d'y revenir", () => {
    const onJump = vi.fn();
    render(<PositionMoveStrip fens={[START, AFTER_E4, AFTER_C5]} index={1} onJump={onJump} />);
    expect(screen.getByText("e4").getAttribute("aria-current")).toBe("true");
    fireEvent.click(screen.getByText("c5"));
    expect(onJump).toHaveBeenCalledWith(2);
  });

  it("écrit les pièces en notation française, dans la liste comme dans la barre du téléphone", () => {
    const fens = [START, AFTER_E4, AFTER_C5, "rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2"];
    const idle = { disabled: false, onStep: () => undefined };
    const list = render(<PositionMoveStrip fens={fens} index={3} onJump={() => undefined} />);
    expect(screen.getByText("Cf3")).toBeInTheDocument();
    list.unmount();
    render(<PositionMoveStrip fens={fens} index={3} onJump={() => undefined} bar={{ previous: idle, next: idle }} />);
    expect(screen.getByText("Cf3")).toBeInTheDocument();
  });

  it("badges theory moves as such, unless they lose points", () => {
    const fens = [START, AFTER_E4, AFTER_C5];
    const { container } = render(<PositionMoveStrip fens={fens} index={2} onJump={() => undefined} theoryPlies={2} verdicts={{ [moveKey(START, AFTER_E4)]: "best", [moveKey(AFTER_E4, AFTER_C5)]: "mistake" }} />);
    expect([...container.querySelectorAll(".live-move-cell .classification-dot")].map((dot) => dot.classList[2])).toEqual(["book", "mistake"]);
  });

  it("numbers the table from the first position and badges the judged moves", () => {
    const { container } = render(<PositionMoveStrip fens={[AFTER_E4, AFTER_C5]} index={1} onJump={() => undefined} verdicts={{ [moveKey(AFTER_E4, AFTER_C5)]: "best" }} />);
    const row = container.querySelectorAll(".live-move-row")[1];
    expect(row.querySelector(".live-move-number")?.textContent).toBe("1.");
    expect(row.querySelector(".live-move-skipped")).not.toBeNull();
    expect(row.querySelector(".classification-dot.best")).not.toBeNull();
  });

  it("n'affiche rien sans coup", () => {
    const { container } = render(<PositionMoveStrip fens={[START]} index={0} onJump={() => undefined} />);
    expect(container.querySelector(".position-moves")).toBeNull();
  });

  it("offers to leave the variation by a right click on its table, only when it is a variation", () => {
    const onLeave = vi.fn();
    const fens = [START, AFTER_E4, AFTER_C5];
    const { container, rerender } = render(<PositionMoveStrip fens={fens} index={1} onJump={() => undefined} onLeave={onLeave} />);
    fireEvent.contextMenu(container.querySelector(".live-move-cell")!, { clientX: 30, clientY: 30 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Quitter la variante/ }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    rerender(<PositionMoveStrip fens={fens} index={1} onJump={() => undefined} />);
    fireEvent.contextMenu(container.querySelector(".live-move-cell")!);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
