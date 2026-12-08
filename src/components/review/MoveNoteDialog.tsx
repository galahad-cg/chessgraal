import { useEffect, useRef } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import MoveNote from "./MoveNote";

/** Desktop: input of the personal note in a modal window (the right-hand panel does not shift). Escape cancels; a click outside does not close, so as not to lose the text. */
export default function MoveNoteDialog({ gameId, ply, label, onClose }: { gameId: string | null; ply: number; label: string; onClose: () => void }) {
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog, true);
  useBackToClose(onClose);
  // The text area handles its own Escape (and stops it): this one serves the buttons.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="confirm-backdrop">
      <div ref={dialog} className="confirm-dialog move-note-dialog" role="dialog" aria-modal="true" aria-label={label}>
        <MoveNote gameId={gameId} ply={ply} label={label} startEditing onDone={onClose} />
      </div>
    </div>
  );
}
