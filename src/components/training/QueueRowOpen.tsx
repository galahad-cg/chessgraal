import type { ReactNode } from "react";

/**
 * The name and summary of a workshop list row, as one button that covers the whole row (its `::after` stretches over the
 * `.training-queue-item`): touching the row plays it. The row's other controls (the star) sit above it and keep their own action.
 */
export default function QueueRowOpen({ label, disabled, onClick, children }: {
  /** The action and the row's name, e.g. “Jouer · Mat du berger”: the tooltip and what a screen reader announces. */
  label: string; disabled?: boolean; onClick: () => void; children: ReactNode;
}) {
  return <button type="button" className="queue-row-open" disabled={disabled} title={label} aria-label={label} onClick={onClick}>{children}</button>;
}
