/**
 * react-chessboard makes the dragged piece disappear where it is dropped (no return animation). When the move is
 * refused, the return to the origin square is replayed chess.com-style: a clone of the piece slides to its square
 * while the real piece stays hidden. To be called synchronously in `onPieceDrop`, while the overlay exists.
 */
import { prefersReducedMotion } from "./mobile";

const RETURN_MS = 100;

export function animatePieceReturn(sourceSquare: string): void {
  if (typeof document === "undefined" || typeof Element.prototype.animate !== "function") return;
  if (prefersReducedMotion()) return;
  const dragged = document.querySelector<HTMLElement>('[data-piece][style*="grabbing"]');
  // The square on screen: other boards stay mounted, hidden, with the same square names (their width is 0).
  const square = Array.from(document.querySelectorAll<HTMLElement>(`[data-square="${sourceSquare}"]`)).find((node) => node.getBoundingClientRect().width > 0);
  if (!dragged || !square) return;

  const from = dragged.getBoundingClientRect();
  const to = square.getBoundingClientRect();
  if (!from.width || !to.width) return;

  const clone = dragged.cloneNode(true) as HTMLElement;
  Object.assign(clone.style, {
    position: "fixed", left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`,
    margin: "0", zIndex: "1000", pointerEvents: "none", transform: "none", cursor: "default",
  });
  document.body.appendChild(clone);

  const original = square.querySelector<HTMLElement>("[data-piece]");
  if (original) original.style.visibility = "hidden";
  const finish = () => {
    clone.remove();
    if (original) original.style.visibility = "";
  };
  const dx = to.left + (to.width - from.width) / 2 - from.left;
  const dy = to.top + (to.height - from.height) / 2 - from.top;
  clone.animate([{ transform: "translate(0, 0)" }, { transform: `translate(${dx}px, ${dy}px)` }], { duration: RETURN_MS, easing: "ease-out" }).onfinish = finish;
  window.setTimeout(finish, RETURN_MS + 200);
}

/** Wraps an `onPieceDrop`: if the move is refused (return `false`), the piece slides back to its square. */
export function withPieceReturn<A extends { sourceSquare: string }>(onDrop: (args: A) => boolean): (args: A) => boolean {
  return (args) => {
    const accepted = onDrop(args);
    if (!accepted) animatePieceReturn(args.sourceSquare);
    return accepted;
  };
}
