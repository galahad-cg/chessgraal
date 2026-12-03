import { useSyncExternalStore } from "react";
import { loadNotes, saveNotes, setNote, type NotesState } from "../lib/personalNotes";

/** Personal notes shared by the Review and the library: a single in-memory state, written to storage at each change. */
let state: NotesState | null = null;
const listeners = new Set<() => void>();
const current = () => (state ??= loadNotes());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function writeNote(gameId: string, ply: number, text: string): boolean {
  state = setNote(current(), gameId, ply, text);
  listeners.forEach((listener) => listener());
  return saveNotes(state);
}

export function usePersonalNotes(): NotesState {
  return useSyncExternalStore(subscribe, current, current);
}
