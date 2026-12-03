import { Check, NotebookPen, X } from "lucide-react";
import { useEffect, useState } from "react";
import { usePersonalNotes, writeNote } from "../../hooks/usePersonalNotes";
import { L } from "../../lib/hints/core";
import { MAX_NOTE_LENGTH, noteAt } from "../../lib/personalNotes";

/**
 * Personal note on the displayed position (`ply` 0: the game as a whole). Reading first, input on click;
 * Ctrl+Enter saves, Escape cancels. Without a library game (`gameId` null), there is nothing to attach the note to.
 */
export default function MoveNote({ gameId, ply, label, startEditing = false, onDone, onEdit }: {
  gameId: string | null; ply: number; label: string;
  /** Opens the input directly (with the existing note); `onDone` is called on save and on cancel. */
  startEditing?: boolean; onDone?: () => void;
  /** Desktop: the input opens elsewhere (modal window) instead of unfolding the panel, which no longer moves. */
  onEdit?: () => void;
}) {
  const notes = usePersonalNotes();
  const note = noteAt(notes, gameId, ply);
  const [draft, setDraft] = useState<string | null>(startEditing ? note ?? "" : null);
  const [failed, setFailed] = useState(false);
  // New position: the input is left (the unsaved draft belonged to the other move).
  useEffect(() => { setDraft(startEditing ? note ?? "" : null); setFailed(false); }, [gameId, ply]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!gameId) return null;

  const save = () => {
    if (draft === null) return;
    setFailed(!writeNote(gameId, ply, draft));
    setDraft(null);
    onDone?.();
  };
  const cancel = () => { setDraft(null); onDone?.(); };
  if (draft !== null) {
    return (
      <div className="move-note is-editing">
        <label className="move-note-label" htmlFor="move-note-input"><NotebookPen size={14} aria-hidden="true" />{label}</label>
        <textarea
          id="move-note-input"
          value={draft}
          maxLength={MAX_NOTE_LENGTH}
          rows={3}
          autoFocus
          placeholder={ply ? L("Ce que tu pensais, ce qu’il fallait voir…", "What you were thinking, what you should have seen…") : L("Ce que tu retiens de cette partie…", "What you take away from this game…")}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); save(); }
            if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); cancel(); }
          }}
        />
        <div className="move-note-actions">
          <button type="button" className="secondary-button" onClick={cancel}><X size={16} aria-hidden="true" />{L("Annuler", "Cancel")}</button>
          <button type="button" className="primary-button" onClick={save}><Check size={16} aria-hidden="true" />{L("Enregistrer", "Save")}</button>
        </div>
      </div>
    );
  }
  if (!note) {
    return (
      <button type="button" className="move-note-add" onClick={() => (onEdit ? onEdit() : setDraft(""))}>
        <NotebookPen size={14} aria-hidden="true" />{ply ? L("Ajouter une note sur ce coup", "Add a note on this move") : L("Ajouter une note sur la partie", "Add a note on this game")}
      </button>
    );
  }
  return (
    <div className="move-note">
      <span className="move-note-label"><NotebookPen size={14} aria-hidden="true" />{label}</span>
      <p title={note}>{note}</p>
      {failed && <p className="move-note-error" role="alert">{L("Stockage plein : la note n’est pas enregistrée.", "Storage full: the note is not saved.")}</p>}
      <button type="button" className="move-note-edit" onClick={() => (onEdit ? onEdit() : setDraft(note))}>{L("Modifier", "Edit")}</button>
    </div>
  );
}
