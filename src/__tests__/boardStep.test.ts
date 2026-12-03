import { describe, expect, it } from "vitest";
import { nextBoardStep, type BoardStep } from "../lib/boardTheme";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const E5 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
const OPTIONS = { measurable: true, droppedAt: -Infinity, quickMs: 140, animationMs: 480 };
const first: BoardStep = { fen: START, at: -Infinity, animate: false, epoch: 0 };

describe("nextBoardStep (défilement des coups)", () => {
  it("anime un coup isolé, sans remonter le plateau", () => {
    expect(nextBoardStep(first, E4, 1000, OPTIONS)).toMatchObject({ fen: E4, animate: true, epoch: 0 });
  });

  it("défilement vif : pas d'animation, et le plateau est remonté si une animation courait encore", () => {
    const animated = nextBoardStep(first, E4, 1000, OPTIONS);
    const quick = nextBoardStep(animated, E5, 1060, OPTIONS);
    expect(quick).toMatchObject({ fen: E5, animate: false, epoch: 1 });
    // The remounted board is clean: the following quick steps do not remount it again.
    expect(nextBoardStep(quick, E4, 1100, OPTIONS)).toMatchObject({ animate: false, epoch: 1 });
  });

  it("pas de remontage une fois l'animation terminée", () => {
    const animated = nextBoardStep(first, E4, 1000, OPTIONS);
    expect(nextBoardStep(animated, START, 1000 + 480, OPTIONS)).toMatchObject({ animate: true, epoch: 0 });
    expect(nextBoardStep(animated, START, 1000 + 481, { ...OPTIONS, measurable: false })).toMatchObject({ animate: false, epoch: 0 });
  });

  it("saut de plusieurs coups : posé tout de suite, remontage seulement si une animation courait", () => {
    const farAway = "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 1";
    expect(nextBoardStep(first, farAway, 1000, OPTIONS)).toMatchObject({ animate: false, epoch: 0 });
    const animated = nextBoardStep(first, E4, 1000, OPTIONS);
    expect(nextBoardStep(animated, farAway, 1200, OPTIONS)).toMatchObject({ animate: false, epoch: 1 });
  });

  it("même position : rien ne change", () => {
    const step = nextBoardStep(first, E4, 1000, OPTIONS);
    expect(nextBoardStep(step, E4, 1010, OPTIONS)).toBe(step);
  });
});
