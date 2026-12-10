import { createContext, type ReactNode } from "react";

/** Where a drill session (favourites, mixed traps) puts its count: the same strip as an exercise, in place of the tabs. Provided by the Training panel. */
export const SessionStripSlot = createContext<HTMLElement | null>(null);

/** “Exercise 3/10 · Level 2” pill and its gauge, shared by the exercises and the drill sessions. */
export function SessionStrip({ wording, now, total, extra }: { wording: string; now: number; total: number; extra?: ReactNode }) {
  return (
    <div className="inspector-session" aria-live="polite">
      <div><strong><span className="session-wording">{wording}</span><b className="session-now">{now}</b><span className="session-total">/{total}</span>{extra}</strong></div>
      <div className="training-session-progress"><i style={{ width: `${(now / total) * 100}%` }} /></div>
    </div>
  );
}
