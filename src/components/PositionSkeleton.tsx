import { useEffect, useState } from "react";
import { L } from "../lib/hints/core";

/** Time the loading must last before the skeleton is shown: a load shorter than this never shows it. */
const SHOW_AFTER_MS = 500;

/**
 * Placeholder of the Position view while its chunk loads: tabs, evaluation gauge, coach's bubble, board, then the move chips
 * and the navigation bar, in the real view's order (the phone stacks them, the desktop puts board and panel side by side).
 */
export function PositionSkeleton() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <section className="training-center training-skeleton position-skeleton" role="status" aria-busy="true" aria-label={L("Chargement…", "Loading…")}>
      <div className="skeleton-grid" aria-hidden="true">
        <i className="sk-block skeleton-gauge" />
        <div className="skeleton-board sk-block" />
        <div className="skeleton-inspector">
          <div className="skeleton-tabs">
            <i className="sk-block skeleton-tab" />
            <i className="sk-block skeleton-tab" />
            <i className="sk-block skeleton-tab" />
          </div>
          <div className="skeleton-body">
            <i className="sk-block skeleton-bubble" />
            <div className="skeleton-chips"><i className="sk-block skeleton-chip" /><i className="sk-block skeleton-chip" /></div>
            <div className="skeleton-bar"><i className="sk-block skeleton-nav" /><i className="sk-block skeleton-nav skeleton-nav-wide" /></div>
            <i className="sk-block skeleton-line skeleton-line-short skeleton-variations" />
          </div>
        </div>
      </div>
    </section>
  );
}
