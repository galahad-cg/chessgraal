import { useLayoutEffect, type RefObject } from "react";

/** Marks a box that scrolls and goes on below (data-more): its text would otherwise stop mid-line with nothing to say so. */
export function useMoreBelow(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mark = () => {
      const style = el.scrollHeight - el.scrollTop - el.clientHeight > 2 ? getComputedStyle(el) : null;
      const more = style?.overflowY === "auto" || style?.overflowY === "scroll";
      // The cue sticks above the bottom padding, which differs from screen to screen: it needs it to reach the edge.
      if (style && more) el.style.setProperty("--more-pad", style.paddingBottom);
      el.toggleAttribute("data-more", more);
    };
    mark();
    el.addEventListener("scroll", mark, { passive: true });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mark);
    resize?.observe(el);
    // Typed text and added lines grow the content without resizing the box.
    const content = new MutationObserver(mark);
    content.observe(el, { childList: true, subtree: true, characterData: true });
    return () => { el.removeEventListener("scroll", mark); resize?.disconnect(); content.disconnect(); };
  }, [ref]);
}
