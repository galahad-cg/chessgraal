import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { L } from "../../lib/hints/core";
import { CUP_STEPS, cupFor, cupLine, cupName, type PastWeek } from "../../lib/weekCups";
import type { WeekDay } from "../../lib/dailyGoal";
import type { MedalId } from "../../lib/themeRatings";
import { CupCelebration } from "./SessionCelebration";
import { cupWonTitle } from "./SessionSummaryDialog";
import WeekCup from "./WeekCup";

/** Padding that centres the window on the central panel, where the week is, rather than on the whole screen; none on a phone, which has no such panel. */
function panelInsets(): string | undefined {
  const panel = document.querySelector(".training-board-empty")?.getBoundingClientRect();
  if (!panel?.width) return undefined;
  const side = (value: number) => `${Math.max(16, Math.round(value))}px`;
  return `16px ${side(window.innerWidth - panel.right)} 16px ${side(panel.left)}`;
}

/** Window about the week, in the place where the week is shown. */
function WeekDialog({ title, line, onClose, before, children }: { title: string; line: string; onClose: () => void; before?: ReactNode; children?: ReactNode }) {
  const dialog = useRef<HTMLDivElement>(null);
  const [padding, setPadding] = useState<string>();
  useFocusTrap(dialog, true);
  useBackToClose(onClose);
  useLayoutEffect(() => {
    const place = () => setPadding(panelInsets());
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return <div className="confirm-backdrop week-recap-backdrop" style={{ padding }} onClick={onClose}>
    <div ref={dialog} className="confirm-dialog week-recap" role="dialog" aria-modal="true" aria-labelledby="week-recap-title" aria-describedby="week-recap-result" onClick={(event) => event.stopPropagation()}>
      {before}
      <h2 id="week-recap-title">{title}</h2>
      <p id="week-recap-result">{line}</p>
      {children}
      <button type="button" className="primary-button" onClick={onClose}>{L("Fermer", "Close")}</button>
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
export function CupWonDialog({ cup, week, onClose }: { cup: MedalId; week: WeekDay[]; onClose: () => void }) {
  return <WeekDialog title={cupWonTitle(cup)} line={cupLine(week)} onClose={onClose} before={<CupCelebration cup={cup} />} />;
}
