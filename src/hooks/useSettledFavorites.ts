import { useState } from "react";
import type { Favorites } from "../lib/favorites";

/**
 * The favourites a list is ordered by. A heart given or removed changes the favourites at once but not the order: the row stays where it is
 * (so a second tap lands on the same row), and the list settles again when `key` changes (a search, another side, back from a session).
 */
export function useSettledFavorites(favorites: Favorites, key: string): Favorites {
  const [settled, setSettled] = useState({ key, favorites });
  if (settled.key !== key) setSettled({ key, favorites });
  return settled.key === key ? settled.favorites : favorites;
}
