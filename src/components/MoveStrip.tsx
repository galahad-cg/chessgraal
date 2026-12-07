import { useCallback, useEffect, useRef, type ReactNode, type Ref } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { onPress } from "../lib/press";
import { frenchSan } from "../lib/reviewFormat";
import { tr } from "../i18n";
import { useMoveStripScroll } from "./review/useMoveStripScroll";

export type MoveStripItem = {
  /** Move identifier (half-move); also used as `data-ply`. */
  ply: number;
  /** Number shown before the move (« 3. », « 3.. »), absent when it goes without saying. */
  number?: string;
  label: string;
  selected: boolean;
  /** Classification chip (Review). */
  badge?: ReactNode;
  onSelect: () => void;
  /** Long press with a finger (mobile): opens the move's secondary action (note, in the Review). */
  onLongPress?: () => void;
  /** The move carries a note: small mark after the move. */
  noted?: boolean;
};

const LONG_PRESS_MS = 450;

/**
 * Scrolling move strip, the same in the Review and in the Traps: number, move, current move highlighted.
 * Centring on the current move and picking a move by scrolling come from `useMoveStripScroll` (`listRef`, `onScroll`).
 * With a mouse, the wheel scrolls the strip.
 */
export default function MoveStrip({ items, label, listRef, onScroll }: {
  items: MoveStripItem[];
  label: string;
  listRef?: Ref<HTMLOListElement>;
  onScroll?: () => void;
}) {
  const own = useRef<HTMLOListElement | null>(null);
  // Stable reference: a ref recreated at every render would be detached then reattached (the Review tracks the « mounted » state through it).
  const setRef = useCallback((el: HTMLOListElement | null) => {
    own.current = el;
    if (typeof listRef === "function") listRef(el);
    else if (listRef) (listRef as { current: HTMLOListElement | null }).current = el;
  }, [listRef]);
  const longTimer = useRef(0);
  const longFired = useRef(false);
  // A vertical wheel scrolls the strip sideways (native listener: React's is passive and the page would scroll too).
  useEffect(() => {
    const strip = own.current;
    if (!strip) return;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || strip.scrollWidth <= strip.clientWidth) return;
      event.preventDefault();
      strip.scrollLeft += event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY;
    };
    strip.addEventListener("wheel", onWheel, { passive: false });
    return () => strip.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <ol
      className="review-move-strip"
      aria-label={label}
      onScroll={onScroll}
      ref={setRef}
    >
      {items.map((item) => {
        const press = onPress(item.onSelect, { mouseOnly: true });
        const longPress = item.onLongPress;
        return (
          <li key={item.ply}>
            {item.number && <span className="review-strip-number">{item.number}</span>}
            {/* With a finger, only a tap released without moving picks the move: dragging scrolls the strip (the browser then cancels the long press). */}
            <button
              type="button"
              data-ply={item.ply}
              className={item.selected ? "selected" : undefined}
              aria-current={item.selected ? "true" : undefined}
              onPointerDown={(event) => {
                press.onPointerDown(event);
                if (!longPress || event.pointerType === "mouse") return;
                window.clearTimeout(longTimer.current);
                longFired.current = false;
                longTimer.current = window.setTimeout(() => { longFired.current = true; longPress(); }, LONG_PRESS_MS);
              }}
              onPointerUp={(event) => { press.onPointerUp(event); window.clearTimeout(longTimer.current); }}
              onPointerCancel={(event) => { press.onPointerCancel(event); window.clearTimeout(longTimer.current); }}
              onClick={(event) => {
                if (longFired.current) { longFired.current = false; event.preventDefault(); return; }
                press.onClick(event);
              }}
              onContextMenu={longPress ? (event) => event.preventDefault() : undefined}
            >
              {item.badge}
              {item.label}
              {item.noted && <span className="review-strip-noted" aria-hidden="true">✎</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export type StepControl = {
  disabled: boolean;
  onStep: () => void;
  /** Held press: called continuously (must read the up-to-date state, see lib/press.ts). */
  repeat?: () => void;
  /** The arrow pulses to invite advancing (line just opened). */
  cue?: boolean;
};

/**
 * « previous arrow · move strip · next arrow » bar, the same as in the Review: used by the Traps.
 * With arrows, scrolling the strip also steps through the moves (the one passing through the centre).
 * `leading`: button placed before the previous arrow (« back » from a line); `trailing`: after the next arrow (Position menu).
 * Numbers: `startNumber` = number of the first move; `blackFirst` = this first move is Black's (« 3.. »).
 */
export function MoveStripBar({ items, label, previous, next, leading, trailing }: { items: MoveStripItem[]; label: string; /** Without arrows (e.g. memory training: nothing to browse) the strip takes up the whole bar. */ previous?: StepControl; next?: StepControl; leading?: ReactNode; trailing?: ReactNode }) {
  // Without arrows (training in progress) scrolling only reads the moves: nothing to step to.
  const { setMoveStrip, handleStripScroll } = useMoveStripScroll({
    index: items.find((item) => item.selected)?.ply ?? 0,
    locked: !previous && !next,
    moveCount: items.length,
    goTo: (ply) => items.find((item) => item.ply === ply)?.onSelect(),
  });
  return (
    <div className={`review-live-controls move-strip-bar${leading ? " has-leading" : ""}${trailing ? " has-trailing" : ""}${previous || next ? "" : " no-steps"}`}>
      {leading}
      {previous && <button type="button" {...onPress(previous.onStep, { repeat: previous.repeat })} disabled={previous.disabled} aria-label={tr("position.prevMove")}><ChevronLeft size={20} aria-hidden="true" /></button>}
      <MoveStrip label={label} items={items} listRef={setMoveStrip} onScroll={handleStripScroll} />
      {next && <button type="button" className={next.cue && !next.disabled ? "step-cue" : undefined} {...onPress(next.onStep, { repeat: next.repeat })} disabled={next.disabled} aria-label={tr("position.nextMove")}><ChevronRight size={20} aria-hidden="true" /></button>}
      {trailing}
    </div>
  );
}

/** Strip items for a line of moves: numbers « 3. » before White's moves (and « 3.. » before a first Black move), `view` move highlighted (0 = start, nothing chosen). */
export function lineStripItems(sans: string[], { startNumber = 1, blackFirst = false, view, onSelect }: { startNumber?: number; blackFirst?: boolean; view: number; onSelect: (view: number) => void }): MoveStripItem[] {
  return sans.map((san, index) => {
    const white = blackFirst ? index % 2 === 1 : index % 2 === 0;
    const turn = startNumber + Math.floor((index + (blackFirst ? 1 : 0)) / 2);
    return {
      ply: index + 1,
      number: white ? `${turn}.` : index === 0 ? `${turn}..` : undefined,
      label: frenchSan(san),
      selected: view === index + 1,
      onSelect: () => onSelect(index + 1),
    };
  });
}
