import { START_FEN } from "./fenEditor";

/** Last state of the Position view: kept in memory when changing tab (the view is unmounted), lost on page reload. `history`: positions played before `text`; `redo`: the undone ones, valid while `at` is shown; `lead`: the line opened from another screen, up to the position it opened on. */
export const positionSession = { text: START_FEN, flipped: false, tool: null as string | null, lastPiece: null as string | null, analysing: true, loadedId: null as string | null, playing: true, view: "editor" as "editor" | "catalogue", history: [] as string[], redo: { at: "", fens: [] as string[] }, lead: [] as string[] };

/** Prepares the Position view to open on `fen` in exploration (legal moves, Stockfish on), from another screen. `past`: the positions that led to it, to step back through. */
export function openPositionSession(fen: string, flipped = false, past: readonly string[] = []): void {
  Object.assign(positionSession, { text: fen, flipped, analysing: true, loadedId: null, playing: true, view: "editor", history: [...past], redo: { at: "", fens: [] }, lead: past.length ? [...past, fen] : [] });
}
