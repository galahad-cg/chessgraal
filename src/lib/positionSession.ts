import { START_FEN } from "./fenEditor";

/** Last state of the Position view: kept in memory when changing tab (the view is unmounted), lost on page reload. */
export const positionSession = { text: START_FEN, flipped: false, tool: null as string | null, lastPiece: null as string | null, analysing: true, loadedId: null as string | null, playing: true, view: "editor" as "editor" | "catalogue" };

/** Prepares the Position view to open on `fen` in exploration (legal moves, Stockfish on), from another screen. */
export function openPositionSession(fen: string, flipped = false): void {
  Object.assign(positionSession, { text: fen, flipped, analysing: true, loadedId: null, playing: true, view: "editor" });
}
