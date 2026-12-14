import { describe, expect, it } from "vitest";
import { openPositionSession, positionSession } from "../lib/positionSession";

describe("openPositionSession", () => {
  it("prepares the Position view to explore the given position", () => {
    Object.assign(positionSession, { playing: false, view: "catalogue", loadedId: "x", analysing: false });
    const fen = "rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2";
    openPositionSession(fen, true);
    expect(positionSession).toMatchObject({ text: fen, flipped: true, playing: true, view: "editor", loadedId: null, analysing: true, history: [], redo: { at: "", fens: [] } });
  });

  it("keeps the moves that led to the position, to step back through", () => {
    openPositionSession("fen-after", false, ["start", "fen-before"]);
    expect(positionSession).toMatchObject({ text: "fen-after", history: ["start", "fen-before"], lead: ["start", "fen-before", "fen-after"] });
  });
});
