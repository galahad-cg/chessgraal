import { useRef, type CSSProperties, type ReactNode } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";

// Phone note sheet, opened by a long press on a move: it appears under the finger
// still on the strip, and releasing that finger must not press one of its buttons.
export default function MoveNoteSheet({ label, style, onClose, children }: { label: string; style?: CSSProperties; onClose: () => void; children: ReactNode }) {
  useBackToClose(onClose);
  const pressed = useRef(false);
  return (
    <div
      className="move-note-sheet"
      role="dialog"
      aria-label={label}
      style={style}
      onPointerDownCapture={() => { pressed.current = true; }}
      // The emulated mouse events of that release: keep the focus in the text area.
      onMouseDownCapture={(event) => { if (!pressed.current) event.preventDefault(); }}
      // A keyboard activation has no click count and passes.
      onClickCapture={(event) => { if (event.detail > 0 && !pressed.current) { event.preventDefault(); event.stopPropagation(); } }}
    >
      {children}
    </div>
  );
}
