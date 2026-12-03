import { useEffect, type RefObject } from "react";
import { keepScreenOn } from "../lib/screenWake";

/**
 * Keeps the screen on as long as the element is displayed (a board, for example): one thinks without touching the screen and the
 * phone must not lock. A hidden tab (`hidden`, `display: none`) does not hold the screen.
 */
export function useScreenOnWhileVisible(ref: RefObject<Element | null>) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    if (typeof IntersectionObserver === "undefined") return keepScreenOn();
    let release: (() => void) | null = null;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.some((entry) => entry.isIntersecting);
      if (visible && !release) release = keepScreenOn();
      else if (!visible && release) { release(); release = null; }
    });
    observer.observe(element);
    return () => { observer.disconnect(); release?.(); };
  }, [ref]);
}
