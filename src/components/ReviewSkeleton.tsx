import { useEffect, useState } from "react";
import { L } from "../lib/hints/core";

/** Time the loading must last before the skeleton is shown: a load shorter than this never shows it. */
const SHOW_AFTER_MS = 500;

/**
 * Placeholder of the Review (summary) while its chunk loads: same order as the real summary
 * (opening line, accuracy and classification table, evaluation curve, figures, « Start »), reusing the Training skeleton's frame.
 */
export function ReviewSkeleton() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <section className="training-center training-skeleton review-skeleton" role="status" aria-busy="true" aria-label={L("Chargement…", "Loading…")}>
      <div className="skeleton-grid" aria-hidden="true">
        <i className="sk-block skeleton-gauge" />
        <div className="skeleton-board sk-block" />
        <div className="skeleton-inspector">
          <div className="skeleton-body">
            <i className="sk-block skeleton-line" />
            <i className="sk-block skeleton-line skeleton-line-short" />
            <div className="skeleton-table">
              {Array.from({ length: 9 }, (_, row) => <i key={row} className="sk-block skeleton-row" />)}
            </div>
            <i className="sk-block skeleton-graph" />
            <div className="skeleton-metrics">
              <i className="sk-block skeleton-card" /><i className="sk-block skeleton-card" />
            </div>
            <i className="sk-block skeleton-pill skeleton-start" />
          </div>
        </div>
      </div>
    </section>
  );
}
