/**
 * The player's personal notes on their games: one note per position (half-move `ply`, 0 = the game as a whole),
 * filed by library game. Pure logic, except the storage at the end of the module.
 */
import { readStoredJson } from "./storageSafety";

export const NOTES_STORAGE_KEY = "chessgraal-notes-v1";
/** Maximum length of a note: enough to write a plan or a variation, not a book. */
export const MAX_NOTE_LENGTH = 2000;

export type GameNotes = { plies: Record<string, string>; updatedAt: string };
export type NotesState = { version: 1; games: Record<string, GameNotes> };

export const emptyNotes = (): NotesState => ({ version: 1, games: {} });

/** Notes of a game, ignoring the keys inherited from Object (« constructor », « __proto__ »…): an identifier must never land on the prototype. */
const gameNotes = (state: NotesState, gameId: string): GameNotes | undefined => (Object.hasOwn(state.games, gameId) ? state.games[gameId] : undefined);

/** Writes (or erases, if the text is empty) the note of a position; a game without a note disappears from the storage. */
export function setNote(state: NotesState, gameId: string, ply: number, text: string, now: number = Date.now()): NotesState {
  if (gameId === "__proto__") return state;
  const clean = text.trim().slice(0, MAX_NOTE_LENGTH);
  const plies = { ...(gameNotes(state, gameId)?.plies ?? {}) };
  if (clean) plies[ply] = clean;
  else delete plies[ply];
  const games = { ...state.games };
  if (Object.keys(plies).length) games[gameId] = { plies, updatedAt: new Date(now).toISOString() };
  else delete games[gameId];
  return { version: 1, games };
}

export function noteAt(state: NotesState, gameId: string | null, ply: number): string {
  return (gameId && gameNotes(state, gameId)?.plies[ply]) || "";
}

/** Annotated half-moves of a game (without the overall note, ply 0). */
export function notedPlies(state: NotesState, gameId: string | null): Set<number> {
  const plies = gameId ? gameNotes(state, gameId)?.plies : undefined;
  return new Set(Object.keys(plies ?? {}).map(Number).filter((ply) => ply > 0));
}

/** Every note of a game (game note and move notes) in one lowercase string, for the search of the Library. */
export function noteSearchText(state: NotesState, gameId: string): string {
  return Object.values(gameNotes(state, gameId)?.plies ?? {}).join("\n").toLowerCase();
}

export function noteCount(state: NotesState, gameId: string): number {
  return Object.keys(gameNotes(state, gameId)?.plies ?? {}).length;
}

export function parseNotes(value: unknown): NotesState {
  const data = value as Partial<NotesState> | null;
  if (!data || data.version !== 1 || !data.games || typeof data.games !== "object") return emptyNotes();
  const games: Record<string, GameNotes> = {};
  for (const [gameId, game] of Object.entries(data.games)) {
    if (gameId === "__proto__" || !game || typeof game !== "object" || !game.plies || typeof game.plies !== "object") continue;
    const plies: Record<string, string> = {};
    for (const [ply, text] of Object.entries(game.plies)) {
      if (/^\d+$/.test(ply) && typeof text === "string" && text.trim()) plies[ply] = text.slice(0, MAX_NOTE_LENGTH);
    }
    if (Object.keys(plies).length) games[gameId] = { plies, updatedAt: typeof game.updatedAt === "string" ? game.updatedAt : "" };
  }
  return { version: 1, games };
}

export function loadNotes(): NotesState {
  try {
    return parseNotes(readStoredJson(NOTES_STORAGE_KEY, null));
  } catch {
    return emptyNotes();
  }
}

/** Returns false if the storage refused (full or unavailable): the note then stays only on screen. */
export function saveNotes(state: NotesState): boolean {
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
