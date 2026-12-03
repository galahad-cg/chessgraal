import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Menu } from "lucide-react";

/** ☰ button and its panel (rendered in `<body>`, placed above the button); `children` receives `close` to close the panel after an action. */
export default function PositionMenu({ title, children }: { title: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  /** The panel is rendered in `<body>` with `position: fixed` (the parent panels would clip or shift it): it is placed above the button when opened. */
  const [anchor, setAnchor] = useState<CSSProperties>({});
  const menuRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) { if (event.key === "Escape") setOpen(false); return; }
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  return (
    <div className="position-menu" ref={menuRef}>
      <button type="button" className="position-icon-button" aria-expanded={open} aria-haspopup="true" aria-controls="position-menu-panel" aria-label="Menu" title={title} onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        // Button in the left half of the screen: the panel aligns with its left edge, otherwise with its right edge.
        const side = rect.left + rect.width / 2 < window.innerWidth / 2 ? { left: Math.max(8, rect.left) } : { right: Math.max(8, window.innerWidth - rect.right) };
        const below = window.innerHeight - rect.bottom;
        // Above the button if there is more room, otherwise below (button at the top of the screen); scrolling if the panel overflows.
        setAnchor(rect.top >= below
          ? { ...side, bottom: window.innerHeight - rect.top + 6, maxHeight: rect.top - 14, overflowY: "auto" }
          : { ...side, top: rect.bottom + 6, maxHeight: below - 14, overflowY: "auto" });
        setOpen((wasOpen) => !wasOpen);
      }}>
        <Menu size={18} aria-hidden="true" />
      </button>
      {open && createPortal(<div className="position-menu-panel" id="position-menu-panel" ref={panelRef} style={anchor}>{children(() => setOpen(false))}</div>, document.body)}
    </div>
  );
}
