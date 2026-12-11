import { useLayoutEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "../lib/mobile";

/** Element that changes place when the screen goes from one mode to another (the tabs, for their part, stay at the very top). */
const SLIDING = [".review-live-board-panel"];
const SLIDE = { duration: 420, easing: "cubic-bezier(.4, 0, .2, 1)" };

/** Between Exploration and Edition the board must not move: we then measure the board itself (the block's top also holds Edition's row of pieces). */
function slidingTop(target: HTMLElement | null, byBoard: boolean): number | null {
  if (!target) return null;
  const square = byBoard ? target.querySelector<HTMLElement>("[data-square]") : null;
  return (square ?? target).getBoundingClientRect().top;
}
const bothBoards = (a: string, b: string) => (a === "explore" || a === "edit") && (b === "explore" || b === "edit");

/**
 * Gradual passage between Exploration and Edition: the layouts do not have the same structure, no CSS transition
 * links them. We measure the board just before the mode change and, once the new layout is in place, we slide it
 * from its old place to the new one; the content of the tab fades in. The catalogue is a page of its own:
 * it appears and leaves at once.
 */
export function useModeSlide(root: RefObject<HTMLElement | null>, mode: string) {
  const last = useRef(mode);
  /** Positions from before the change: read at render, when the DOM still shows the old mode (during a transition included). */
  const before = useRef<(number | null)[] | null>(null);
  if (last.current !== mode && !before.current && root.current) {
    const byBoard = bothBoards(last.current, mode);
    before.current = SLIDING.map((selector) => slidingTop(root.current!.querySelector<HTMLElement>(selector), byBoard));
  }
  useLayoutEffect(() => {
    const element = root.current;
    const previous = { mode: last.current, tops: before.current ?? [] };
    last.current = mode;
    before.current = null;
    if (!element || previous.mode === mode || previous.mode === "catalogue" || mode === "catalogue") return;
    const targets = SLIDING.map((selector) => element.querySelector<HTMLElement>(selector));
    const byBoard = bothBoards(previous.mode, mode);
    const tops = targets.map((target) => slidingTop(target, byBoard));
    if (prefersReducedMotion()) return;
    targets.forEach((target, index) => {
      const from = previous.tops[index];
      const to = tops[index];
      if (!target || from == null || to == null || Math.abs(from - to) < 2) return;
      // The block is transparent: while sliding, it would show what is underneath. Above for the duration of the slide.
      Object.assign(target.style, { position: "relative", zIndex: "2" });
      const slide = target.animate([{ transform: `translateY(${from - to}px)` }, { transform: "none" }], SLIDE);
      slide.onfinish = slide.oncancel = () => { target.style.position = target.style.zIndex = ""; };
    });
    // The tab's content appears once the board is in place (otherwise it shows through it during the slide).
    element.querySelectorAll<HTMLElement>(".inspector-tab-content > *").forEach((child) => child.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 200, easing: "ease-out", fill: "backwards" }));
  });
}
