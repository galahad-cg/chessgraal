import { useCallback, useEffect, useRef, useState } from "react";

const squareAt = (x: number, y: number) => {
  for (const el of document.elementsFromPoint(x, y)) {
    const square = el.closest<HTMLElement>("[data-square]")?.dataset.square;
    if (square) return square;
  }
  return null;
};

/**
 * Arrow exercises: while a piece is dragged, the arrow is drawn live from its square to the hovered square
 * (the piece itself does not move). `begin` when the piece is picked up, `end` on release or cancellation.
 */
export function useDragArrow() {
  const [uci, setUci] = useState<string | null>(null);
  const [active, setActive] = useState(false);
  const stop = useRef<(() => void) | null>(null);

  const end = useCallback(() => {
    stop.current?.();
    stop.current = null;
    setActive(false);
    setUci(null);
  }, []);

  const begin = useCallback((from: string) => {
    stop.current?.();
    const onMove = (event: PointerEvent) => {
      const square = squareAt(event.clientX, event.clientY);
      setUci(square && square !== from ? `${from}${square}` : null);
    };
    // The release is handled by the board first: we wait until it has recorded the final arrow.
    const onUp = () => window.setTimeout(end, 0);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    stop.current = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    setActive(true);
  }, [end]);

  useEffect(() => () => stop.current?.(), []);

  // The CSS (cursor, carried piece) cannot rely on the library's inline style: we put a class on <body>.
  useEffect(() => {
    document.body.classList.toggle("arrow-dragging", active);
    return () => document.body.classList.remove("arrow-dragging");
  }, [active]);

  return { uci, active, begin, end };
}
