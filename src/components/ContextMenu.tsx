import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../hooks/useBackToClose";
import { useFocusTrap } from "../hooks/useFocusTrap";
import "./PopupMenu.css";

/** Where the right click happened (viewport coordinates). */
export type MenuPoint = { x: number; y: number };

/**
 * Menu opened at the pointer by a right click (or a long press on a phone), on the surface of `PopupMenu`: rows take
 * `popup-menu-item`. Closes on Escape, on a click outside, or when the phone's back is used; `children` receives `close`.
 */
export default function ContextMenu({ point, label, onClose, children }: {
  point: MenuPoint;
  /** Accessible name of the menu. */
  label: string;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, true);
  useBackToClose(onClose, true);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Keeps the panel inside the window: it opens to the left of / above the pointer when there is no room to the right / below.
  const EDGE = 8;
  const right = point.x > window.innerWidth - 240;
  const below = window.innerHeight - point.y;
  const placement = right ? { right: Math.max(EDGE, window.innerWidth - point.x) } : { left: Math.max(EDGE, point.x) };
  const style = below < 120 && point.y > below
    ? { ...placement, bottom: window.innerHeight - point.y, maxHeight: point.y - EDGE }
    : { ...placement, top: point.y, maxHeight: below - EDGE };

  return createPortal(<>
    <div className="popup-menu-backdrop" onClick={onClose} onContextMenu={(event) => { event.preventDefault(); onClose(); }} />
    <div className="popup-menu" ref={panelRef} role="menu" aria-label={label} style={style}>{children(onClose)}</div>
  </>, document.body);
}
