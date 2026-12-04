import { useEffect, useRef, useState } from "react";

type Props = {
  /** CSS selector of the element to bring out; the rest of the page is dimmed. */
  target: string;
  caption: string;
  /** Called after a few seconds or at the next touch/click anywhere (which still reaches what is under it). */
  onNext: () => void;
};

const STEP_MS = 3600;
const PAD = 4;

type Box = { left: number; top: number; width: number; height: number; radius: number };

/** Dims the page around one element, with a thin pulsing ring on it. It never blocks the element or the page: the user decides what to do. */
export default function Spotlight({ target, caption, onNext }: Props) {
  const [box, setBox] = useState<Box | null>(null);
  const shown = box !== null;
  const nextRef = useRef(onNext);
  nextRef.current = onNext; // the caller’s closure changes at every render: timers must not restart

  // Follows the element (scroll, resize, layout shift) without ever capturing events.
  useEffect(() => {
    let frame = 0;
    let missing = 0;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(target);
      if (el) {
        missing = 0;
        const r = el.getBoundingClientRect();
        const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        setBox((old) =>
          old && old.left === r.left && old.top === r.top && old.width === r.width && old.height === r.height
            ? old
            : { left: r.left, top: r.top, width: r.width, height: r.height, radius },
        );
      } else if (++missing > 300) { // up to ~5 s: the analysis view may still be loading
        nextRef.current(); // the target does not exist (any more): move on
        return;
      }
      frame = requestAnimationFrame(measure);
    };
    frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  useEffect(() => {
    const next = () => nextRef.current();
    if (!shown) return; // the clock starts once the element is on screen
    const timer = window.setTimeout(next, STEP_MS);
    window.addEventListener("pointerdown", next, { capture: true, once: true });
    return () => { window.clearTimeout(timer); window.removeEventListener("pointerdown", next, { capture: true }); };
  }, [target, shown]);

  if (!box) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const beside = box.left + box.width < vw * 0.3; // sidebar tab: caption on its right
  const above = !beside && box.top > vh * 0.55;
  const captionStyle = beside
    ? { left: box.left + box.width + PAD + 10, top: box.top + box.height / 2, transform: "translateY(-50%)" }
    : { left: Math.min(Math.max(box.left + box.width / 2, 120), vw - 120), top: above ? box.top - PAD - 10 : box.top + box.height + PAD + 10, transform: above ? "translate(-50%, -100%)" : "translateX(-50%)" };
  return (
    <div className="spotlight" aria-hidden="true">
      <i className="spotlight-ring" style={{ left: box.left - PAD, top: box.top - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2, borderRadius: box.radius + PAD }} />
      <span className="spotlight-caption" style={captionStyle}>{caption}</span>
    </div>
  );
}
