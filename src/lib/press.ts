import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";

type PressOptions = {
  /** By finger, only the click (finger released without moving) triggers the action (except with `undo`). */
  mouseOnly?: boolean;
  /**
   * List that scrolls by finger: the action still fires on the touch press (with `pending` true), then
   * `confirm` is called when the finger lifts, or `undo` if the browser takes the gesture over to scroll.
   */
  undo?: () => void;
  confirm?: () => void;
  /** Button held down: `repeat` is called continuously (it must read the current state, not that of the press). */
  repeat?: () => void;
};

/** Delay before the held press repeats, then the repetition rhythm (which then accelerates down to the floor). */
const REPEAT_DELAY_MS = 400;
const REPEAT_INTERVAL_START_MS = 110;
const REPEAT_INTERVAL_MIN_MS = 10;
const REPEAT_ACCELERATION = 0.75;

/**
 * Navigation button held down: `held` from the press, `repeating` once the steps chain together.
 * Galahad uses it to stay silent during the press and not comment on the moves scrolling by.
 */
type HoldState = { held: boolean; repeating: boolean };
let hold: HoldState = { held: false, repeating: false };
const holdListeners = new Set<() => void>();
function setHold(next: HoldState) {
  if (next.held === hold.held && next.repeating === hold.repeating) return;
  hold = next;
  holdListeners.forEach((listener) => listener());
}
export const subscribeHold = (listener: () => void) => {
  holdListeners.add(listener);
  return () => { holdListeners.delete(listener); };
};
// Read separately (simple values): a simple click does not change `repeating`, and only the subscribers to `held` re-render.
export const isHeld = () => hold.held;
export const isRepeating = () => hold.repeating;

/**
 * A held arrow key repeats at the keyboard's rhythm, not the screen's: on a slow one the steps pile up until React gives up.
 * A repeat arriving before the previous step is painted is therefore dropped, before any screen reads it.
 */
export function paceHeldArrows() {
  let unpainted = false;
  window.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.repeat && unpainted) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    unpainted = true;
    window.requestAnimationFrame(() => window.setTimeout(() => { unpainted = false; }));
  }, true);
}

function startRepeat(button: HTMLButtonElement, step: () => void) {
  let frame = 0;
  let timer = window.setTimeout(() => {
    setHold({ held: true, repeating: true });
    let delay = REPEAT_INTERVAL_START_MS;
    const tick = () => {
      if (button.disabled || !button.isConnected) { stop(); return; }
      step();
      delay = Math.max(REPEAT_INTERVAL_MIN_MS, delay * REPEAT_ACCELERATION);
      // The next step waits for this one to be painted: chained faster than the screen renders them, they pile up until React gives up.
      frame = window.requestAnimationFrame(() => { timer = window.setTimeout(tick, delay); });
    };
    timer = window.setTimeout(tick, delay);
  }, REPEAT_DELAY_MS);
  // Released anywhere (a button that has become inactive at the end of the game no longer receives the event).
  const stop = () => {
    window.clearTimeout(timer);
    window.cancelAnimationFrame(frame);
    setHold({ held: false, repeating: false });
    window.removeEventListener("pointerup", stop, true);
    window.removeEventListener("pointercancel", stop, true);
    window.removeEventListener("blur", stop);
    button.removeEventListener("pointerleave", stop);
  };
  window.addEventListener("pointerup", stop, true);
  window.addEventListener("pointercancel", stop, true);
  window.addEventListener("blur", stop);
  button.addEventListener("pointerleave", stop);
}

/** Continuation of a touch press not yet decided, captured at the moment of the press (later renders already change the state). */
const pendingPress = new WeakMap<HTMLButtonElement, Pick<PressOptions, "undo" | "confirm">>();

/**
 * Button that acts as soon as it is pressed (finger or mouse down), without waiting for it to be released; the click that follows is then ignored.
 * The keyboard always goes through the click.
 */
export function onPress(action: (pending: boolean) => void, { mouseOnly = false, undo, confirm, repeat }: PressOptions = {}) {
  return {
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
      const button = event.currentTarget;
      const touch = event.pointerType !== "mouse";
      if (event.button !== 0 || button.disabled || (mouseOnly && !undo && touch)) return;
      button.dataset.pressed = "";
      const pending = touch && undo !== undefined;
      if (pending) pendingPress.set(button, { undo, confirm });
      if (repeat) setHold({ held: true, repeating: false });
      action(pending);
      if (repeat) startRepeat(button, repeat);
    },
    onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => {
      const press = pendingPress.get(event.currentTarget);
      pendingPress.delete(event.currentTarget);
      press?.confirm?.();
    },
    // The browser takes the gesture over to scroll: the press was not a choice.
    onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => {
      const button = event.currentTarget;
      const press = pendingPress.get(button);
      pendingPress.delete(button);
      delete button.dataset.pressed;
      press?.undo?.();
    },
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      const button = event.currentTarget;
      if (button.dataset.pressed === undefined) action(false);
      delete button.dataset.pressed;
    },
  };
}
