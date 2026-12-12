import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The band beside the back button on a phone, where a session says its name. Null on a computer, where it stays in the panel. */
export const BackTitleSlot = createContext<HTMLElement | null>(null);

/** Name and state of a trap, opening, series or timed session. */
export function SessionHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  const slot = useContext(BackTitleSlot);
  const text = <div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>;
  return slot ? createPortal(<>{text}{action}</>, slot) : <div className="training-card-heading trap-heading">{text}{action}</div>;
}
