/** Catalogue of positions (FEN) saved from the Position view, with an optional title and subtitle. */

import { getActiveLanguage, translate } from "../i18n";

export type SavedPosition = {
  id: string;
  fen: string;
  title: string;
  subtitle: string;
  /** Optional label (“Objectif 2000”…), empty if absent. */
  tag: string;
  savedAt: string;
};

export const POSITIONS_KEY = "chessgraal-positions-v1";

export function loadPositions(): SavedPosition[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? "[]");
    return (Array.isArray(parsed) ? parsed.filter(
      (item): item is SavedPosition => !!item && typeof item === "object" && typeof item.id === "string" && typeof item.fen === "string",
    ).map((item) => ({ ...item, title: item.title ?? "", subtitle: localizedSubtitle(item.fen, item.subtitle ?? ""), tag: item.tag ?? "" })) : []);
  } catch {
    return [];
  }
}

export function savePositions(items: SavedPosition[]): void {
  localStorage.setItem(POSITIONS_KEY, JSON.stringify(items));
}

/** Default subtitle of a position: the side to move. */
export function defaultSubtitle(fen: string): string {
  return translate(getActiveLanguage(), fen.split(" ")[1] === "b" ? "position.blackToMove" : "position.whiteToMove");
}

/** A default subtitle saved in either language follows the active one; a typed one is kept. */
function localizedSubtitle(fen: string, subtitle: string): string {
  return /^(trait aux (blancs|noirs)|(white|black) to move)$/i.test(subtitle) ? defaultSubtitle(fen) : subtitle;
}

/** Adds a position at the head of the catalogue; returns the new list. */
export function addPosition(fen: string, title: string, subtitle: string, tag = ""): SavedPosition[] {
  const entry: SavedPosition = { id: crypto.randomUUID(), fen, title: title.trim(), subtitle: subtitle.trim() || defaultSubtitle(fen), tag: tag.trim(), savedAt: new Date().toISOString() };
  const next = [entry, ...loadPositions()];
  savePositions(next);
  return next;
}

/** Replaces the position and texts of an existing entry (same identifier, same rank); returns the new list. */
export function updatePosition(id: string, fen: string, title: string, subtitle: string, tag: string): SavedPosition[] {
  const next = loadPositions().map((item) =>
    item.id === id ? { ...item, fen, title: title.trim(), subtitle: subtitle.trim() || defaultSubtitle(fen), tag: tag.trim() } : item,
  );
  savePositions(next);
  return next;
}

/** Puts a deleted position back at its original rank (undo); no effect if it is already there. */
export function restorePosition(item: SavedPosition, index: number): SavedPosition[] {
  const current = loadPositions();
  if (current.some((entry) => entry.id === item.id)) return current;
  const next = [...current];
  next.splice(Math.min(Math.max(index, 0), next.length), 0, item);
  savePositions(next);
  return next;
}

export function removePosition(id: string): SavedPosition[] {
  const next = loadPositions().filter((item) => item.id !== id);
  savePositions(next);
  return next;
}
