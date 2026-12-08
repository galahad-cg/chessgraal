import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../hooks/useBackToClose";
import { useFocusTrap } from "../hooks/useFocusTrap";
import "./PopupMenu.css";

/**
 * Button and its drop-down panel, rendered in `<body>`. Closes on Escape or on a tap outside; the focus stays in the
 * panel while open and returns to the button. Rows take `popup-menu-item`; `children` receives `close`.
 */
export default function PopupMenu({ className, triggerClassName, icon, label, title, role, children }: {
  /** Placement of the wrapper around the button. */
  className: string;
  triggerClassName: string;
  icon: ReactNode;
  /** Accessible label of the button. */
  label: string;
  title?: string;
  /** `menu` when every row is a `menuitem`. */
  role?: "menu";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  /** `position: fixed` (the parent panels would clip or shift the panel): placed from the button when opened. */
  const [anchor, setAnchor] = useState<CSSProperties>({});
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  useFocusTrap(panelRef, open);
  useBackToClose(() => setOpen(false), open);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={className}>
      <button type="button" className={triggerClassName} aria-expanded={open} aria-haspopup="true" aria-controls={open ? panelId : undefined} aria-label={label} title={title} onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        // Button in the left half of the screen: the panel aligns with its left edge, otherwise with its right edge.
        const side = rect.left + rect.width / 2 < window.innerWidth / 2 ? { left: Math.max(8, rect.left) } : { right: Math.max(8, window.innerWidth - rect.right) };
        const below = window.innerHeight - rect.bottom;
        // Above the button if there is more room, otherwise below (button at the top of the screen); scrolling if the panel overflows.
        setAnchor(rect.top >= below
          ? { ...side, bottom: window.innerHeight - rect.top + 6, maxHeight: rect.top - 14 }
          : { ...side, top: rect.bottom + 6, maxHeight: below - 14 });
        setOpen((wasOpen) => !wasOpen);
      }}>
        {icon}
      </button>
      {open && createPortal(<>
        <div className="popup-menu-backdrop" onClick={() => setOpen(false)} />
        <div className="popup-menu" id={panelId} ref={panelRef} role={role} style={anchor}>{children(() => setOpen(false))}</div>
      </>, document.body)}
    </div>
  );
}
