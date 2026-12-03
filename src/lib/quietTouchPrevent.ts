/**
 * Piece dragging (dnd-kit, inside react-chessboard) calls `preventDefault()` at the end of each gesture, cancelable or not.
 * On a non-cancelable `touchend` (scrolling in progress), Chrome writes « [Intervention] Ignored attempt to cancel a touchend event ».
 * Cancelling an event that cannot be cancelled does nothing: we skip the call, the console stays clean and the behaviour does not change.
 */
const TOUCH_EVENTS = new Set(["touchstart", "touchmove", "touchend", "touchcancel"]);

export function quietTouchPrevent(): void {
  const proto = Event.prototype as Event & { __quietTouch?: boolean };
  if (proto.__quietTouch) return;
  proto.__quietTouch = true;
  const original = proto.preventDefault;
  proto.preventDefault = function preventDefault(this: Event) {
    if (!this.cancelable && TOUCH_EVENTS.has(this.type)) return;
    original.call(this);
  };
}
