import { useEffect, useState } from "react";

/** Gives react-chessboard time to clean up the grabbed piece itself after a drop. */
const SETTLE_MS = 350;

/** `detail` of the touchcancel that `useTouchBoardArrows` sends to let go of a piece: not an end of gesture. */
export const ARROW_GESTURE_CANCEL = "arrow-gesture";

/** A piece still transparent (a drag's ghost, `draggingPieceGhostStyle`) or hidden (animated return of a refused move) with no piece « in hand » on screen. */
function pieceStuckInvisible(): boolean {
  if (document.querySelector('[data-piece][style*="grabbing"]')) return false;
  return Array.from(document.querySelectorAll<HTMLElement>("[data-piece]")).some((piece) => piece.style.opacity === "0" || piece.style.visibility === "hidden");
}

/**
 * react-chessboard keeps « grabbed piece » in memory: if the end of the drag arrives before the render that records it
 * (phone busy with the analysis, quick swipe over a piece), the state stays stuck and the starting piece stays
 * invisible, while still being movable. After each end of gesture, we notice it and return a new key to
 * give to `<Chessboard key=…>`: the board is remounted, the piece reappears.
 */
export function useStuckPieceGuard(): number {
  const [key, setKey] = useState(0);
  useEffect(() => {
    let timer = 0;
    let fingerDown = false;
    const settle = (event: Event) => {
      // The synthetic touchcancel of the finger arrows (long press then slide) is not an end of gesture: remounting the board then
      // made the piece blink and erased the arrow being drawn.
      if (event instanceof CustomEvent && event.detail === ARROW_GESTURE_CANCEL) return;
      if (event.type === "touchstart") { fingerDown = true; return; }
      if (event.type === "touchend" || event.type === "touchcancel") fingerDown = ((event as TouchEvent).touches?.length ?? 0) > 0;
      window.clearTimeout(timer);
      const check = () => {
        if (fingerDown) { timer = window.setTimeout(check, SETTLE_MS); return; }
        if (pieceStuckInvisible()) setKey((current) => current + 1);
      };
      timer = window.setTimeout(check, SETTLE_MS);
    };
    const ends = ["touchstart", "pointerup", "pointercancel", "touchend", "touchcancel", "mouseup"] as const;
    for (const end of ends) window.addEventListener(end, settle, true);
    return () => {
      window.clearTimeout(timer);
      for (const end of ends) window.removeEventListener(end, settle, true);
    };
  }, []);
  return key;
}
