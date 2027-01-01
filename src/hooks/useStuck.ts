import { useEffect, type RefObject } from "react";

/** The box a sticky element is held by: its nearest scroll container, whether or not its content overflows yet (a list may still be loading). */
function scrollBox(element: Element) {
  for (let box = element.parentElement; box; box = box.parentElement) {
    if (/auto|scroll|hidden/.test(getComputedStyle(box).overflowY)) return box;
  }
  return null;
}

/** Sets `data-stuck` on a `position: sticky` element while it is held at its `top`, for a style that differs from its place in the page. */
export function useStuck(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element || typeof IntersectionObserver === "undefined") return undefined;
    let observer: IntersectionObserver | null = null;
    const observe = () => {
      observer?.disconnect();
      // One pixel under the line where it is held, and no lower edge: only a held element is cut, not one still half below the screen.
      const top = Math.ceil(parseFloat(getComputedStyle(element).top) || 0) + 1;
      observer = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        element.toggleAttribute("data-stuck", Boolean(entry.rootBounds && entry.boundingClientRect.top < entry.rootBounds.top));
      }, { root: scrollBox(element), rootMargin: `-${top}px 0px 99999px 0px`, threshold: 1 });
      observer.observe(element);
    };
    observe();
    // The screen turns: another box scrolls, and the element rests elsewhere.
    window.addEventListener("resize", observe);
    return () => { observer?.disconnect(); window.removeEventListener("resize", observe); };
  }, [ref, enabled]);
}
