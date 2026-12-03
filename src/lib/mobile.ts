import { useCallback, useSyncExternalStore } from "react";

/** Mobile and tablet (same threshold as the styles: narrow or touch screen): the Review fits on the screen, the variations have their own page. */
const MOBILE_QUERY = "(max-width: 900px), (pointer: coarse)";

/** Value of a CSS media query, kept up to date (false where matchMedia does not exist). */
export function useMediaQuery(query: string): boolean {
  // Stable subscription: without it, each render (each move of the Review) unsubscribed then resubscribed.
  const subscribe = useCallback((listener: () => void) => {
    const list = mediaList(query);
    list?.addEventListener?.("change", listener);
    return () => list?.removeEventListener?.("change", listener);
  }, [query]);
  return useSyncExternalStore(subscribe, () => mediaList(query)?.matches ?? false);
}

// One MediaQueryList per query, rather than a new one at each read; stored by `matchMedia` (the tests replace it).
const mediaLists = new WeakMap<typeof window.matchMedia, Map<string, MediaQueryList>>();
function mediaList(query: string): MediaQueryList | null {
  const match = window.matchMedia;
  if (typeof match !== "function") return null;
  let lists = mediaLists.get(match);
  if (!lists) mediaLists.set(match, (lists = new Map()));
  let list = lists.get(query);
  if (!list) lists.set(query, (list = match.call(window, query)));
  return list;
}

export function useIsMobile(): boolean {
  return useMediaQuery(MOBILE_QUERY);
}
