import { useEffect, useState } from "react";
import { L } from "../lib/hints/core";

/** Time the loading must last before the skeleton is shown: a load shorter than this never shows it. */
const SHOW_AFTER_MS = 500;
// The page goes through several skeletons in a row (App, then each step of the calculation): the delay counts from the first one.
let sequenceStart = 0;
let lastUnmount = -Infinity;

/**
 * Placeholder of the training page while it mounts: same frame as the real page (evaluation gauge, board, right-hand panel),
 * so nothing jumps when the content arrives. The delay is counted in JavaScript, not in CSS: while the main thread is busy
 * (heavy mount), a CSS delay elapses unseen and the skeleton would flash for one frame just before the page.
 */
export function TrainingSkeleton() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const now = performance.now();
    if (now - lastUnmount > 1000) sequenceStart = now;
    const timer = window.setTimeout(() => setShown(true), Math.max(0, SHOW_AFTER_MS - (now - sequenceStart)));
    return () => { window.clearTimeout(timer); lastUnmount = performance.now(); };
  }, []);
  if (!shown) return null;
  return (
    <section className="training-center training-skeleton" role="status" aria-busy="true" aria-label={L("Chargement…", "Loading…")}>
      <div className="skeleton-grid" aria-hidden="true">
        <i className="sk-block skeleton-gauge" />
        <div className="skeleton-board sk-block" />
        <div className="skeleton-inspector">
          {/* Same order as the Training home: tabs (My game / Workshops), sub-tabs, start buttons (phone only), figures, goals. */}
          <div className="skeleton-tabs">
            <i className="sk-block skeleton-tab" />
            <i className="sk-block skeleton-tab" />
          </div>
          <div className="skeleton-body">
            <div className="skeleton-switch">
              <i className="sk-block" /><i className="sk-block" /><i className="sk-block" /><i className="sk-block" />
            </div>
            <div className="skeleton-actions">
              <i className="sk-block skeleton-pill" />
              <i className="sk-block skeleton-line skeleton-line-short skeleton-link" />
              <div className="skeleton-pair"><i className="sk-block skeleton-pill" /><i className="sk-block skeleton-pill" /></div>
            </div>
            <div className="skeleton-metrics">
              <i className="sk-block skeleton-card" /><i className="sk-block skeleton-card" /><i className="sk-block skeleton-card" /><i className="sk-block skeleton-card" />
            </div>
            <i className="sk-block skeleton-line skeleton-line-short" />
            <i className="sk-block skeleton-card skeleton-card-tall" />
            <i className="sk-block skeleton-card skeleton-card-tall" />
            <i className="sk-block skeleton-line" />
            <i className="sk-block skeleton-card skeleton-card-tall" />
          </div>
        </div>
      </div>
    </section>
  );
}
