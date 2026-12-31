import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** How long a finger stays on the avatar to put him to sleep. */
export const NAP_HOLD_MS = 2000;
/** With a mouse: this many left clicks in a row, at the system's own pace. */
const NAP_CLICKS = 3;
/** A finger that slides further is scrolling the page. */
const HOLD_SLACK_PX = 12;

/**
 * Little trick that puts Galahad to sleep: a long press with a finger, a triple click with a mouse. The slightest following press or key wakes him.
 * `handlers` go on the avatar; `isNapClick` says whether a click belongs to the trick and must do nothing else.
 */
export function useNapGesture() {
  const [napping, setNapping] = useState(false);
  const press = useRef({ touch: false, held: false, x: 0, y: 0, timer: 0 });
  const release = () => window.clearTimeout(press.current.timer);
  useEffect(() => {
    const { current } = press;
    return () => window.clearTimeout(current.timer);
  }, []);
  useEffect(() => {
    if (!napping) return;
    const wake = () => setNapping(false);
    const events = ["pointerdown", "keydown"] as const;
    events.forEach((name) => window.addEventListener(name, wake));
    return () => events.forEach((name) => window.removeEventListener(name, wake));
  }, [napping]);

  const handlers = {
    onPointerDown: ({ pointerType, clientX, clientY }: PointerEvent) => {
      release();
      const touch = pointerType !== "mouse";
      const timer = touch ? window.setTimeout(() => { press.current.held = true; setNapping(true); }, NAP_HOLD_MS) : 0;
      press.current = { touch, held: false, x: clientX, y: clientY, timer };
    },
    onPointerMove: ({ clientX, clientY }: PointerEvent) => {
      if (Math.hypot(clientX - press.current.x, clientY - press.current.y) > HOLD_SLACK_PX) release();
    },
    onPointerUp: release,
    onPointerCancel: release,
  };
  const isNapClick = ({ detail }: MouseEvent) => {
    const { touch, held } = press.current;
    if (touch) return held;
    if (detail === NAP_CLICKS) setNapping(true);
    // The clicks of a hand carried away by its momentum wake him, no more.
    return detail >= NAP_CLICKS;
  };
  return { napping, handlers, isNapClick };
}
