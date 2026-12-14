/**
 * Openings and traps the user has marked with a star. They are listed first in their workshop and make up
 * “My favourites” (see drill.ts).
 */
import { REPLIES_TO_D4, REPLIES_TO_E4, studyId } from "./openingBook";
import { readStoredJson } from "./storageSafety";

/** An opening is kept as the user plays it: side and variation (`null`: all variations). */
export type OpeningFavorite = { color: "w" | "b"; family: string; variation: string | null };
export type Favorites = { openings: OpeningFavorite[]; traps: string[] };

export const FAVORITES_KEY = "chessgraal-favorites-v1";

export const favoriteId = (favorite: OpeningFavorite): string => studyId(favorite.color, favorite.family, favorite.variation);

export function loadFavorites(): Favorites {
  const raw = readStoredJson(FAVORITES_KEY, null) as { openings?: unknown; traps?: unknown } | null;
  const openings = (Array.isArray(raw?.openings) ? raw.openings : []).filter((entry): entry is OpeningFavorite => {
    const favorite = entry as Partial<OpeningFavorite> | null;
    // The collections of defences left the list: a star given to one earlier is dropped.
    return Boolean(favorite) && favorite!.family !== REPLIES_TO_E4 && favorite!.family !== REPLIES_TO_D4 && (favorite!.color === "w" || favorite!.color === "b") && typeof favorite!.family === "string" && (favorite!.variation === null || typeof favorite!.variation === "string");
  });
  const traps = (Array.isArray(raw?.traps) ? raw.traps : []).filter((id): id is string => typeof id === "string");
  return { openings, traps };
}

const listeners = new Set<() => void>();
let revision = 0;

/** Told at every star given or taken away, for the screens that do not hold the list themselves. */
export function subscribeFavorites(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const favoritesRevision = (): number => revision;

function save(favorites: Favorites): Favorites {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  } catch {
    // The stars stay displayed for the session if the storage is unavailable.
  }
  revision++;
  for (const listener of listeners) listener();
  return favorites;
}

export function toggleTrapFavorite(id: string): Favorites {
  const favorites = loadFavorites();
  return save({ ...favorites, traps: favorites.traps.includes(id) ? favorites.traps.filter((other) => other !== id) : [...favorites.traps, id] });
}

/** Stars several traps at once (`on`), or takes the stars of all of them away. */
export function setTrapFavorites(ids: readonly string[], on: boolean): Favorites {
  const favorites = loadFavorites();
  const kept = favorites.traps.filter((id) => !ids.includes(id));
  return save({ ...favorites, traps: on ? [...kept, ...ids] : kept });
}

export function toggleOpeningFavorite(favorite: OpeningFavorite): Favorites {
  const favorites = loadFavorites();
  const id = favoriteId(favorite);
  const others = favorites.openings.filter((other) => favoriteId(other) !== id);
  return save({ ...favorites, openings: others.length < favorites.openings.length ? others : [...others, favorite] });
}
