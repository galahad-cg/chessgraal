import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { L } from "../../lib/hints/core";
import { CUP_STEPS, cupFor, cupName, type PastWeek } from "../../lib/weekCups";
import WeekCup from "./WeekCup";

/** Padding that centres the window on the central panel, where the week is, rather than on the whole screen; none on a phone, which has no such panel. */
function panelInsets(): string | undefined {
  const panel = document.querySelector(".training-board-empty")?.getBoundingClientRect();
  if (!panel?.width) return undefined;
  const side = (value: number) => `${Math.max(16, Math.round(value))}px`;
  return `16px ${side(window.innerWidth - panel.right)} 16px ${side(panel.left)}`;
}

/** Last week's result, shown once on the first visit of the new week. */
export default function WeekRecapDialog({ week, onClose }: { week: PastWeek; onClose: () => void }) {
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

  const won = cupFor(week.days);
  return <div className="confirm-backdrop week-recap-backdrop" style={{ padding }} onClick={onClose}>
    <div ref={dialog} className="confirm-dialog week-recap" role="dialog" aria-modal="true" aria-labelledby="week-recap-title" aria-describedby="week-recap-result" onClick={(event) => event.stopPropagation()}>
      <h2 id="week-recap-title">{won && cupName(won)}</h2>
      <p id="week-recap-result">{L(`${week.days} jour(s) réussi(s) la semaine dernière`, `${week.days} day(s) reached last week`)}</p>
      <ol className="week-recap-steps">
        {CUP_STEPS.map((step) => <li key={step.cup} aria-current={step.cup === won ? "step" : undefined}>
          <span><WeekCup cup={step.cup} won={week.days >= step.days} engraved={step.cup === won} /></span>
          <span className="sr-only">{`${cupName(step.cup)}${L(" : ", ": ")}`}</span>
          <strong>{L(`${step.days} jour(s)`, `${step.days} day(s)`)}</strong>
        </li>)}
      </ol>
      <button type="button" className="primary-button" onClick={onClose}>{L("Fermer", "Close")}</button>
    </div>
  </div>;
}
