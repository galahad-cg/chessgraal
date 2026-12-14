import { describe, expect, it } from "vitest";
import { openPositionSession, positionSession, restorePositionSession, savePositionSession } from "../lib/positionSession";

describe("saved Position session", () => {
  it("brings back the board and its line after the app is closed", () => {
    openPositionSession("fen-after", true, ["start", "fen-before"]);
    positionSession.redo = { at: "fen-after", fens: ["fen-next"] };
    savePositionSession();
    openPositionSession("another");
    restorePositionSession();
    expect(positionSession).toMatchObject({ text: "fen-after", flipped: true, history: ["start", "fen-before"], redo: { at: "fen-after", fens: ["fen-next"] }, lead: ["start", "fen-before", "fen-after"] });
  });

  it("ignores an unreadable entry", () => {
    openPositionSession("current");
    for (const entry of ["{", "null", JSON.stringify({ text: "x", history: [1] })]) {
      localStorage.setItem("chessgraal-position-session-v1", entry);
      restorePositionSession();
    }
    expect(positionSession.text).toBe("current");
  });
});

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
