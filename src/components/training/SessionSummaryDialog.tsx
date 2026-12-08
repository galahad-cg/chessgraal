import { CalendarDays } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { L } from "../../lib/hints/core";
import CloseButton from "../CloseButton";
import SessionCelebration from "./SessionCelebration";
import { formatDuration, type SessionRecord } from "./trainingSessions";

/** The title follows the result: we do not congratulate a session in which nothing succeeded. */
export function sessionTitle({ attempts, successes }: Pick<SessionRecord, "attempts" | "successes">): string {
  if (successes === 0) return L("Séance difficile, on y retourne !", "A tough session, let’s go back at it!");
  return successes / Math.max(1, attempts) >= 0.7 ? L("Bravo, belle séance !", "Well done, a great session!") : L("Séance terminée, tu progresses !", "Session finished, you’re making progress!");
}

/** End-of-session summary in an overlaid window: once closed, the page underneath is exactly the one from before. */
export default function SessionSummaryDialog({ record, daily, closeX = true, onClose, children }: {
  record: SessionRecord;
  /** Cross at the top right; to be removed when the content already has its own “Fermer” button. */
  closeX?: boolean;
  /** Problem of the day session: neither gauge nor session congratulations, only the problem's result. */
  daily?: { solved: boolean };
  onClose: () => void;
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog, true);
  useBackToClose(onClose);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="confirm-backdrop session-summary-backdrop" onClick={onClose}>
      <div ref={dialog} className="confirm-dialog session-summary" role="dialog" aria-modal="true" aria-labelledby="session-summary-title" onClick={(event) => event.stopPropagation()}>
        {closeX && <CloseButton className="session-summary-x" label={L("Fermer le bilan", "Close the summary")} onClick={onClose} />}
        {daily ? <>
          <div className="session-celebration"><CalendarDays className="session-daily-icon" size={44} aria-hidden="true" /></div>
          <span className="review-eyebrow">{L("PROBLÈME DU JOUR", "DAILY PUZZLE")}</span>
          <h2 id="session-summary-title">{daily.solved ? L("Réussi !", "Solved!") : L("Raté aujourd’hui", "Missed today")}</h2>
          <p>{daily.solved ? L(`Résolu en ${formatDuration(record.durationSeconds)}.`, `Solved in ${formatDuration(record.durationSeconds)}.`) : L("Il reviendra en révision.", "It will come back for review.")}</p>
        </> : <>
          <SessionCelebration attempts={record.attempts} successes={record.successes} />
          <span className="review-eyebrow">{L("SESSION TERMINÉE", "SESSION FINISHED")}</span>
          <h2 id="session-summary-title">{sessionTitle(record)}</h2>
          {/* The gauge already says the success: here only the path. */}
          <p>{L(`${record.completed}/${record.planned} position(s) parcourue(s) · ${formatDuration(record.durationSeconds)}`, `${record.completed}/${record.planned} position(s) covered · ${formatDuration(record.durationSeconds)}`)}</p>
        </>}
        {children}
      </div>
    </div>
  );
}
