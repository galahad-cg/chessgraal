import { useRef, type TouchEvent as ReactTouchEvent } from "react";

/** Elements that slide with the finger: the two « pages » of Galahad's slot (his bubble; the variations and the engine setting). */
const LAYERS = ".position-coach, .candidate-explorer, .live-engine-bar";

/**
 * Mobile: Galahad's slot carries two pages side by side (Galahad on the left, variations on the right); a horizontal swipe
 * on this slot goes from one to the other. The displayed page follows the finger, resists in the wrong direction and comes back
 * gently if the gesture is too short; the new page enters from its side (CSS: `slot-in-left` / `slot-in-right`).
 * `second`: the second page (variations) is displayed; `onChange(second)` asks for the other page.
 */
export function useSlotSwipe({ enabled, second, onChange }: { enabled: boolean; second: boolean; onChange: (second: boolean) => void }) {
  const gesture = useRef<{ x: number; y: number; layers: HTMLElement[] } | null>(null);
  const release = (animate: boolean) => {
    for (const layer of gesture.current?.layers ?? []) {
      layer.style.transition = animate ? "translate 140ms ease-out, opacity 140ms ease-out" : "";
      layer.style.translate = "";
      layer.style.opacity = "";
    }
  };
  if (!enabled) return {};
  return {
    onTouchStart: (event: ReactTouchEvent<HTMLElement>) => {
      const touch = event.touches[0];
      const layers = Array.from(event.currentTarget.closest(".review-live-workspace")?.querySelectorAll<HTMLElement>(LAYERS) ?? []).filter((layer) => getComputedStyle(layer).display !== "none");
      gesture.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY, layers } : null;
    },
    onTouchMove: (event: ReactTouchEvent<HTMLElement>) => {
      const start = gesture.current;
      const touch = event.touches[0];
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      if (Math.abs(dx) < Math.abs(touch.clientY - start.y)) return;
      // The useful direction is leftwards for Galahad, rightwards for the variations; the other direction resists.
      const resisted = !second === dx > 0 ? dx * 0.25 : dx;
      for (const layer of start.layers) {
        layer.style.transition = "none";
        layer.style.translate = `${Math.round(resisted)}px 0`;
        layer.style.opacity = String(Math.max(0.25, 1 - Math.abs(resisted) / 220));
      }
    },
    onTouchEnd: (event: ReactTouchEvent<HTMLElement>) => {
      const start = gesture.current;
      const touch = event.changedTouches[0];
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      const forward = second ? dx >= 40 : dx <= -40;
      const switching = forward && Math.abs(dx) >= Math.abs(touch.clientY - start.y) * 1.5;
      release(!switching);
      gesture.current = null;
      if (switching) onChange(!second);
    },
    onTouchCancel: () => { release(true); gesture.current = null; },
  };
}
