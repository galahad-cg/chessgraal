import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { L } from "../../lib/hints/core";
import { CUP_STEPS, cupFor, cupLine, cupName, type PastWeek } from "../../lib/weekCups";
import type { WeekDay } from "../../lib/dailyGoal";
import type { MedalId } from "../../lib/themeRatings";
import { CupCelebration } from "./SessionCelebration";
import { cupWonTitle, goalReachedEyebrow } from "./SessionSummaryDialog";
import WeekCup from "./WeekCup";

/** Padding that centres the window on the central panel, where the week is, rather than on the whole screen; none on a phone, which has no such panel. */
function panelInsets(): string | undefined {
  const panel = document.querySelector(".training-board-empty")?.getBoundingClientRect();
  if (!panel?.width) return undefined;
  const side = (value: number) => `${Math.max(16, Math.round(value))}px`;
  return `16px ${side(window.innerWidth - panel.right)} 16px ${side(panel.left)}`;
}

/** Window about the week or a medal, in the place where the week is shown. */
export function WeekDialog({ title, line, onClose, before, eyebrow, overScreen = false, reward = false, closeLabel, closeAfter, className = "", children }: {
  title: ReactNode;
  line: ReactNode;
  onClose: () => void;
  before?: ReactNode;
  eyebrow?: string | null;
  /** Centred on the screen, like the session's summary it follows. */
  overScreen?: boolean;
  /** Shown once: a stray tap beside the window must not skip it. */
  reward?: boolean;
  closeLabel?: string;
  /** Seconds before the button appears, in a place kept from the start. */
  closeAfter?: number;
  className?: string;
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const [padding, setPadding] = useState<string>();
  useFocusTrap(dialog, true);
  useBackToClose(onClose);
  useLayoutEffect(() => {
    if (overScreen) return undefined;
    const place = () => setPadding(panelInsets());
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [overScreen]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return <div className="confirm-backdrop week-recap-backdrop" data-over-screen={overScreen || undefined} style={{ padding }} onClick={reward ? undefined : onClose}>
    <div ref={dialog} tabIndex={-1} className={`confirm-dialog week-recap ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby="week-recap-title" aria-describedby="week-recap-result" onClick={(event) => event.stopPropagation()}>
      {before}
      {eyebrow && <span className="review-eyebrow">{eyebrow}</span>}
      <h2 id="week-recap-title">{title}</h2>
      <p id="week-recap-result">{line}</p>
      {children}
      <button
        type="button"
        className={closeAfter === undefined ? "primary-button" : "primary-button late-button"}
        style={closeAfter === undefined ? undefined : { "--wait": `${closeAfter.toFixed(2)}s` } as CSSProperties}
        onAnimationEnd={closeAfter === undefined ? undefined : (event) => event.currentTarget.focus()}
        onClick={onClose}
      >{closeLabel ?? L("Fermer", "Close")}</button>
    </div>
  </div>;
}

/** Last week's result, shown once on the first visit of the new week. */
export default function WeekRecapDialog({ week, onClose }: { week: PastWeek; onClose: () => void }) {
  const won = cupFor(week.days);
  return <WeekDialog title={won ? cupName(won) : ""} line={L(`La semaine dernière : ${week.days} jour(s) sur 7`, `Last week: ${week.days} day(s) out of 7`)} onClose={onClose}>
    <ol className="week-recap-steps">
      {CUP_STEPS.map((step) => <li key={step.cup} aria-current={step.cup === won ? "step" : undefined}>
        <span><WeekCup cup={step.cup} won={week.days >= step.days} engraved={step.cup === won} monday={week.monday} /></span>
        <span className="sr-only">{`${cupName(step.cup)}${L(" : ", ": ")}${L(`${step.days} jour(s)`, `${step.days} day(s)`)}`}</span>
        <strong aria-hidden="true">{step.days}</strong>
      </li>)}
    </ol>
  </WeekDialog>;
}

/** Cup won outside a session (traps, openings, time trial), which has no summary to show it in. */
export function CupWonDialog({ cup, week, goalReached = false, closeLabel, onClose }: { cup: MedalId; week: WeekDay[]; goalReached?: boolean; closeLabel?: string; onClose: () => void }) {
  return <WeekDialog reward eyebrow={goalReached ? goalReachedEyebrow() : null} title={cupWonTitle(cup)} line={cupLine(week)} closeLabel={closeLabel} onClose={onClose} before={<CupCelebration cup={cup} />} />;
}
