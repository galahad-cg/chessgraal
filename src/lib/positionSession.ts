import { Chess } from "chess.js";
import { START_FEN } from "./fenEditor";
import { fenPositionKey } from "./openings";
import type { MoveClass } from "./types";

const STORAGE_KEY = "chessgraal-position-session-v1";
const KEPT_VERDICTS = 300;

/** A move, known by the positions it links. */
export const moveKey = (before: string, after: string): string => `${fenPositionKey(before)}>${fenPositionKey(after)}`;

/** Whether the UCI move played from `before` gives the position `after`. */
export function playsInto(before: string, uci: string, after: string): boolean {
  try {
    const chess = new Chess(before);
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return fenPositionKey(chess.fen()) === fenPositionKey(after);
  } catch {
    return false;
  }
}

/** Last state of the Position view: kept when changing tab (the view is unmounted) and, for the board and its line, after the app is closed. `history`: positions played before `text`; `redo`: the undone ones, valid while `at` is shown; `lead`: the line opened from another screen, up to the position it opened on; `verdicts`: the moves judged on the board, by `moveKey`. */
export const positionSession = { text: START_FEN, flipped: false, tool: null as string | null, lastPiece: null as string | null, analysing: true, loadedId: null as string | null, playing: true, view: "editor" as "editor" | "catalogue", history: [] as string[], redo: { at: "", fens: [] as string[] }, lead: [] as string[], verdicts: {} as Record<string, MoveClass> };

const isFens = (value: unknown): value is string[] => Array.isArray(value) && value.every((fen) => typeof fen === "string");

/** Writes what outlives the app: the board and its line. The editing tool and the open sub-tab start afresh. */
export function savePositionSession(): void {
  const { text, flipped, playing, analysing, loadedId, history, redo, lead } = positionSession;
  const verdicts = Object.fromEntries(Object.entries(positionSession.verdicts).slice(-KEPT_VERDICTS));
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ text, flipped, playing, analysing, loadedId, history, redo, lead, verdicts })); } catch { /* storage full or unavailable: the line lasts until the app closes */ }
}

export function restorePositionSession(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof saved?.text !== "string" || !isFens(saved.history) || !isFens(saved.lead) || typeof saved.redo?.at !== "string" || !isFens(saved.redo.fens)) return;
    const { text, flipped, playing, analysing, loadedId, history, redo, lead } = saved;
    Object.assign(positionSession, { text, flipped: flipped === true, playing: playing !== false, analysing: analysing !== false, loadedId: typeof loadedId === "string" ? loadedId : null, history, redo, lead, verdicts: saved.verdicts && typeof saved.verdicts === "object" ? saved.verdicts : {} });
  } catch { /* unreadable entry: start from the initial position */ }
}
restorePositionSession();

/** Prepares the Position view to open on `fen` in exploration (legal moves, Stockfish on), from another screen. `past`: the positions that led to it, to step back through. */
export function openPositionSession(fen: string, flipped = false, past: readonly string[] = []): void {
  Object.assign(positionSession, { text: fen, flipped, analysing: true, loadedId: null, playing: true, view: "editor", history: [...past], redo: { at: "", fens: [] }, lead: past.length ? [...past, fen] : [], verdicts: {} });
}
