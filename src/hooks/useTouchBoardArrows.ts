import { useEffect } from "react";
import { ARROW_GESTURE_CANCEL } from "../lib/useStuckPieceGuard";

/** Finger left (almost) motionless on a square for this long: the gesture becomes an arrow drawing if it then slides. */
const ARM_MS = 350;
const SLOP = 8;

const squareAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-square]") ?? null;
const fireMouse = (type: "mousedown" | "mouseup" | "mouseover" | "contextmenu", el: HTMLElement, x: number, y: number) =>
  el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 2, buttons: type === "mouseup" || type === "contextmenu" ? 0 : 2, clientX: x, clientY: y, view: window }));

/**
 * Finger arrows on all boards (as on chess.com): long press on a square, then drag to another.
 * react-chessboard already draws arrows with a dragged right click: we replay this gesture to it with mouse events
 * (right click down, hover, release); it takes care of the drawing, the duplicate that erases itself and the erasing on click.
 * A long press without dragging keeps its role (red square, no key held), a quick drag stays a piece move.
 * The browser sends its context menu during the long press, before knowing whether the finger will slide: it is held back
 * until release, and replayed only if no arrow was drawn (otherwise every arrow also placed a red square).
 */
export function useTouchBoardArrows() {
  useEffect(() => {
    let start: { x: number; y: number; el: HTMLElement } | null = null;
    let timer = 0;
    let armed = false;
    let drawing = false;
    let over: HTMLElement | null = null;
    let ownCancel = false;
    /** Square whose context menu (long press) waits for the end of the gesture. */
    let held: HTMLElement | null = null;

    const reset = () => { window.clearTimeout(timer); start = null; armed = false; drawing = false; over = null; held = null; };

    /** The piece move (dnd-kit) and the Review's swipe stop: touchcancel (ignored by our own listener). */
    const cancelPieceDrag = () => {
      ownCancel = true;
      document.dispatchEvent(new CustomEvent("touchcancel", { bubbles: true, detail: ARROW_GESTURE_CANCEL }));
      ownCancel = false;
    };

    const onContextMenu = (event: MouseEvent) => {
      if (!event.isTrusted || !start) return;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      held = (event.target instanceof Element ? event.target.closest<HTMLElement>("[data-square]") : null) ?? start.el;
    };

    /**
     * Between the arming and the first real slide, dnd-kit (activation after 1 px) would still grab the piece: its “grabbed” state
     * is recorded after our cancellation, so the piece stayed invisible during the arrow, and the remount that frees it
     * on release erased the arrow. The pointer events of this stretch therefore never reach it.
     */
    const onPointerMove = (event: PointerEvent) => {
      if (start && armed && !drawing) event.stopPropagation();
    };

    const onStart = (event: TouchEvent) => {
      reset();
      const touch = event.touches[0];
      const el = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-square]") : null;
      if (event.touches.length !== 1 || !touch || !el) return;
      start = { x: touch.clientX, y: touch.clientY, el };
      // From the long press on, dnd-kit no longer waits for the finger: otherwise the first drag grabbed it (the piece turned transparent,
      // the arrows already drawn disappeared) before the arrow drawing let it go.
      timer = window.setTimeout(() => { armed = true; cancelPieceDrag(); }, ARM_MS);
    };

    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      if (drawing) {
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        const square = squareAt(touch.clientX, touch.clientY);
        if (square && square !== over) { over = square; fireMouse("mouseover", square, touch.clientX, touch.clientY); }
        return;
      }
      if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) <= SLOP) {
        // Armed: the first pixels of the slide are not a piece grab either (see `onPointerMove`).
        if (armed) event.stopPropagation();
        return;
      }
      if (!armed) { reset(); return; }
      drawing = true;
      over = start.el;
      // In case a piece is already grabbed: right click on the window = abandon the drag.
      cancelPieceDrag();
      window.dispatchEvent(new Event("contextmenu"));
      navigator.vibrate?.(10);
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      // The hover of the square under the finger follows at the next movement: the board must first have taken the starting square into account.
      fireMouse("mousedown", start.el, start.x, start.y);
    };

    const onEnd = (event: TouchEvent) => {
      if (!start || !drawing) {
        const square = held;
        const { x, y } = start ?? { x: 0, y: 0 };
        reset();
        if (square) fireMouse("contextmenu", square, x, y);
        return;
      }
      // Otherwise the browser would replay a click on the square, which would erase the arrow.
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      const touch = event.changedTouches[0];
      const from = start.el;
      const to = (touch && squareAt(touch.clientX, touch.clientY)) || over || from;
      const x = touch?.clientX ?? start.x;
      const y = touch?.clientY ?? start.y;
      reset();
      fireMouse("mouseup", to, x, y);
      // As with the mouse: the context menu that follows the release is ignored by the board after an arrow.
      if (to !== from) window.setTimeout(() => fireMouse("contextmenu", to, x, y), 0);
    };

    const onCancel = () => {
      if (ownCancel) return;
      if (drawing && start) fireMouse("mouseup", start.el, start.x, start.y);
      reset();
    };

    window.addEventListener("touchstart", onStart, { capture: true, passive: true });
    window.addEventListener("touchmove", onMove, { capture: true, passive: false });
    window.addEventListener("touchend", onEnd, { capture: true, passive: false });
    window.addEventListener("touchcancel", onCancel, true);
    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("contextmenu", onContextMenu, true);
    return () => {
      reset();
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("touchstart", onStart, true);
      window.removeEventListener("touchmove", onMove, true);
      window.removeEventListener("touchend", onEnd, true);
      window.removeEventListener("touchcancel", onCancel, true);
      window.removeEventListener("contextmenu", onContextMenu, true);
    };
  }, []);
}
