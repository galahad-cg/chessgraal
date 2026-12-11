/**
 * Openings and traps the user has marked with a heart. They are listed first in their workshop and make up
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
    // The collections of defences left the list: a heart given to one earlier is dropped.
    return Boolean(favorite) && favorite!.family !== REPLIES_TO_E4 && favorite!.family !== REPLIES_TO_D4 && (favorite!.color === "w" || favorite!.color === "b") && typeof favorite!.family === "string" && (favorite!.variation === null || typeof favorite!.variation === "string");
  });
  const traps = (Array.isArray(raw?.traps) ? raw.traps : []).filter((id): id is string => typeof id === "string");
  return { openings, traps };
}

function save(favorites: Favorites): Favorites {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  } catch {
    // The hearts stay displayed for the session if the storage is unavailable.
  }
  return favorites;
}

export function toggleTrapFavorite(id: string): Favorites {
  const favorites = loadFavorites();
  return save({ ...favorites, traps: favorites.traps.includes(id) ? favorites.traps.filter((other) => other !== id) : [...favorites.traps, id] });
}

export function toggleOpeningFavorite(favorite: OpeningFavorite): Favorites {
  const favorites = loadFavorites();
  const id = favoriteId(favorite);
  const others = favorites.openings.filter((other) => favoriteId(other) !== id);
  return save({ ...favorites, openings: others.length < favorites.openings.length ? others : [...others, favorite] });
}
