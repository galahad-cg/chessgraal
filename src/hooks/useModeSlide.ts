import { useLayoutEffect, useRef, type RefObject } from "react";

/** Element that changes place when the screen goes from one mode to another (the tabs, for their part, stay at the very top). */
const SLIDING = [".review-live-board-panel"];
const SLIDE = { duration: 420, easing: "cubic-bezier(.4, 0, .2, 1)" };
const TAB_CONTENT = ".inspector-tab-content > *";
/** What comes back around the tab's content when leaving the catalogue. */
const AROUND_BOARD = ".review-live-board-panel, .review-live-workspace > .review-eval-bar";

function fadeIn(root: HTMLElement, selector: string, delay = 0) {
  // jsdom has no Element.animate.
  root.querySelectorAll<HTMLElement>(selector).forEach((child) => child.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay, easing: "ease-out", fill: "backwards" }));
}

/** Phone: switching tab is a change of page, what is under (and around) the tabs fades in. */
export function useTabFade(root: RefObject<HTMLElement | null>, tab: string) {
  const last = useRef(tab);
  useLayoutEffect(() => {
    const previous = last.current;
    last.current = tab;
    // « desktop » on either side: the window was resized, no tab was changed.
    if (!root.current || previous === tab || previous === "desktop" || tab === "desktop" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    fadeIn(root.current, `${TAB_CONTENT}, ${AROUND_BOARD}`);
  });
}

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
 * nothing slides to it or from it, the new page only fades in.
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
    if (!element || previous.mode === mode || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (mode === "catalogue") return fadeIn(element, TAB_CONTENT);
    if (previous.mode === "catalogue") return fadeIn(element, `${TAB_CONTENT}, ${AROUND_BOARD}`);
    const targets = SLIDING.map((selector) => element.querySelector<HTMLElement>(selector));
    const byBoard = bothBoards(previous.mode, mode);
    const tops = targets.map((target) => slidingTop(target, byBoard));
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
    fadeIn(element, TAB_CONTENT, 200);
  });
}
