import { useEffect, useState } from "react";

/** Gives react-chessboard time to clean up the grabbed piece itself after a drop. */
const SETTLE_MS = 350;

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
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { if (pieceStuckInvisible()) setKey((current) => current + 1); }, SETTLE_MS);
    };
    const ends = ["pointerup", "pointercancel", "touchend", "touchcancel", "mouseup"] as const;
    for (const end of ends) window.addEventListener(end, settle, true);
    return () => {
      window.clearTimeout(timer);
      for (const end of ends) window.removeEventListener(end, settle, true);
    };
  }, []);
  return key;
}
