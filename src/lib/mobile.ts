import { useCallback, useSyncExternalStore } from "react";

/** Phone view (the styles' `--phone`, src/styles/media.css, which a test keeps equal): narrow screen, or touch screen other than a tablet held in landscape, unless low and wide (a phone on its side, a 200 % zoom). The Review fits on the screen, the variations have their own page.
 * A shape rather than `orientation`: an on-screen keyboard that shortens a tablet held upright must not switch it to the desktop view. */
const SHORT_LANDSCAPE = "(max-height: 600px) and (min-width: 560px) and (min-aspect-ratio: 7/5)";
export const MOBILE_QUERY = `(max-width: 900px) and (not (${SHORT_LANDSCAPE})), (pointer: coarse) and ((max-width: 999.98px) or (not (min-aspect-ratio: 6/5))) and (not (${SHORT_LANDSCAPE}))`;

/** Finger or narrow screen: what depends on the gestures and the missing keyboard rather than on the layout, which a landscape tablet takes from the desktop. */
const TOUCH_QUERY = "(pointer: coarse), (max-width: 900px)";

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

/** “Reduce motion” asked by the system: animations are skipped (false where matchMedia does not exist). */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && (mediaList("(prefers-reduced-motion: reduce)")?.matches ?? false);
}

export function useIsMobile(): boolean {
  return useMediaQuery(MOBILE_QUERY);
}

export function useTouchGestures(): boolean {
  return useMediaQuery(TOUCH_QUERY);
}
