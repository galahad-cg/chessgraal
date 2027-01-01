import { CalendarDays } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { L } from "../../lib/hints/core";
import CloseButton from "../CloseButton";
import { cupName } from "../../lib/weekCups";
import type { MedalId } from "../../lib/themeRatings";
import SessionCelebration, { CupCelebration } from "./SessionCelebration";
import { formatDuration, type SessionRecord } from "./trainingSessions";

/** The eyebrow above already says the session is over: the title only follows the result, and does not congratulate when nothing succeeded. */
export function sessionTitle({ attempts, successes }: Pick<SessionRecord, "attempts" | "successes">): string {
  if (successes === 0) return L("Difficile, on y retourne !", "A tough one, let’s go back at it!");
  return successes / Math.max(1, attempts) >= 0.7 ? L("Bravo, bien joué !", "Well done, nicely played!") : L("Tu progresses !", "You’re making progress!");
}

/** Said above a cup won today: it comes from the day's goal (one won on an earlier day may be announced later). */
export const goalReachedEyebrow = (): string => L("OBJECTIF DU JOUR ATTEINT", "DAILY GOAL REACHED");
export const cupWonTitle = (cup: MedalId): string => L(`${cupName(cup)} gagnée !`, `${cupName(cup)} won!`);

/** “8/10 exercices · 80 % de réussite · 6 min 12 s”; the success is left out when a gauge already says it. */
export function sessionLine(record: SessionRecord, withRate: boolean): string {
  const percent = Math.round(record.successes / Math.max(1, record.attempts) * 100);
  const rate = withRate ? L(` · ${percent} % de réussite`, ` · ${percent}% success`) : "";
  return L(`${record.completed}/${record.planned} exercice(s)${rate} · ${formatDuration(record.durationSeconds)}`, `${record.completed}/${record.planned} exercise(s)${rate} · ${formatDuration(record.durationSeconds)}`);
}

/** End-of-session summary in an overlaid window: once closed, the page underneath is exactly the one from before. */
export default function SessionSummaryDialog({ record, daily, cup, goalReached = false, closeX = true, medalsNext = false, onClose, children }: {
  record: SessionRecord;
  /** Cross at the top right; to be removed when the content already has its own “Fermer” button. */
  closeX?: boolean;
  /** Problem of the day session: neither gauge nor session congratulations, only the problem's result. */
  daily?: { solved: boolean };
  /** Week's cup won by this session: it takes the place of the gauge. */
  cup?: MedalId | null;
  /** The daily goal is reached: said above the cup it gives. */
  goalReached?: boolean;
  /** Medals follow: their button is the only way on, no cross. */
  medalsNext?: boolean;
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

  // A reward is shown once: a stray tap beside the window must not skip it.
  return (
    <div className="confirm-backdrop session-summary-backdrop" onClick={cup || medalsNext ? undefined : onClose}>
      <div ref={dialog} className="confirm-dialog session-summary" role="dialog" aria-modal="true" aria-labelledby="session-summary-title" onClick={(event) => event.stopPropagation()}>
        {closeX && !medalsNext && <CloseButton className="session-summary-x" label={L("Fermer le bilan", "Close the summary")} onClick={onClose} />}
        {daily ? <>
          <div className="session-celebration"><CalendarDays className="session-daily-icon" size={44} aria-hidden="true" /></div>
          <span className="review-eyebrow">{L("PROBLÈME DU JOUR", "DAILY PUZZLE")}</span>
          <h2 id="session-summary-title">{daily.solved ? L("Réussi !", "Solved!") : L("Raté aujourd’hui", "Missed today")}</h2>
          <p>{daily.solved ? L(`Résolu en ${formatDuration(record.durationSeconds)}.`, `Solved in ${formatDuration(record.durationSeconds)}.`) : L("Il reviendra en révision.", "It will come back for review.")}</p>
        </> : <>
          {cup ? <CupCelebration cup={cup} /> : <SessionCelebration attempts={record.attempts} successes={record.successes} />}
          <span className="review-eyebrow">{cup && goalReached ? goalReachedEyebrow() : L("SÉANCE TERMINÉE", "SESSION FINISHED")}</span>
          <h2 id="session-summary-title">{cup ? cupWonTitle(cup) : sessionTitle(record)}</h2>
          {/* The gauge already says the success: here only the path. */}
          <p>{sessionLine(record, Boolean(cup))}</p>
        </>}
        {children}
      </div>
    </div>
  );
}
