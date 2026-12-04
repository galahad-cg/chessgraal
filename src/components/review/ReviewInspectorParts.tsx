import { Eye, EyeOff, X } from "lucide-react";
import type { useSlotSwipe } from "../../lib/slotSwipe";
import { tr } from "../../i18n";
import type { GestureTip } from "../../lib/gestureTips";

/** A finger (animated by CSS) acting on a miniature of what it teaches. */
function GestureDemo({ tip }: { tip: GestureTip }) {
  return (
    <svg className={`gesture-demo gesture-demo-${tip}`} viewBox="0 0 120 64" aria-hidden="true">
      {tip === "arrows" && <>
        {[0, 1, 2, 3, 4, 5].flatMap((col) => [0, 1].map((row) => (
          <rect key={`${col}${row}`} x={col * 20} y={row * 32} width="20" height="32" className={(col + row) % 2 ? "gd-dark" : "gd-light"} />
        )))}
        <path className="gd-arrow" d="M30 48 L90 16" pathLength="1" />
        <path className="gd-arrow-head" d="M90 16 L79 17 M90 16 L84 25" />
      </>}
      {tip === "slot" && <>
        <rect x="10" y="10" width="100" height="34" rx="10" className="gd-bubble" />
        <rect x="24" y="22" width="54" height="5" rx="2.5" className="gd-line" />
        <rect x="24" y="31" width="36" height="5" rx="2.5" className="gd-line" />
        <circle cx="54" cy="56" r="3" className="gd-dot gd-dot-a" />
        <circle cx="66" cy="56" r="3" className="gd-dot gd-dot-b" />
      </>}
      {tip === "note" && <>
        {[0, 1, 2].map((i) => <rect key={i} x={8 + i * 36} y="20" width="32" height="22" rx="6" className={i === 1 ? "gd-chip gd-chip-hit" : "gd-chip"} />)}
        <path className="gd-note" d="M60 4 h16 v10 h-9 l-4 4 v-4 h-3 z" />
      </>}
      <g className="gd-finger">
        <circle className="gd-ring" r="11" />
        <circle className="gd-touch" r="6" />
      </g>
    </svg>
  );
}

/** One gesture tip at a time, with a short animated demo; it goes away once the gesture is done or with its close button. */
export function GestureHint({ tip, onDismiss }: { tip: GestureTip; onDismiss: () => void }) {
  return (
    <div className="review-gesture-hint" role="note" aria-label={tr("rv.gestures.title")}>
      <GestureDemo tip={tip} />
      <p>{tr(`rv.gestures.${tip}`)}</p>
      <button type="button" className="gesture-hint-close" aria-label={tr("rv.gestures.ok")} onClick={onDismiss}><X size={16} aria-hidden="true" /></button>
    </div>
  );
}

/** Progress of the game's analysis, with the button to stop it. */
export function AnalysisProgress({ progress, onStop }: { progress: { done: number; total: number; label: string }; onStop: () => void }) {
  return (
    <div className="review-analysis-progress">
      <span role="status" aria-live="polite" title={progress.label}>{progress.label}</span>
      {progress.total > 0 && <progress max={progress.total} value={progress.done} aria-label={tr("rv.progressAria")} />}
      <button type="button" onClick={onStop}>{tr("rv.stop")}</button>
    </div>
  );
}

/** Banner under the navigation: « Masquer les coups » mode, engine and depth; it carries the swipe gestures of Galahad's slot. */
export function LiveEngineBar({
  guessMode,
  disabled,
  depth,
  onToggleGuess,
  swipe,
  hint,
}: {
  guessMode: boolean;
  /** Help text in place of the switch (the latter is unusable during a variation). */
  hint?: string | null;
  disabled: boolean;
  depth: number;
  onToggleGuess: () => void;
  swipe: ReturnType<typeof useSlotSwipe>;
}) {
  const label = guessMode ? tr("rv.showMovesVerdict") : tr("rv.hideMovesVerdict");
  return (
    <div className="live-engine-bar" {...swipe}>
      {hint ? <span className="live-engine-hint" role="status">{hint}</span> : (
        <button type="button" className={`guess-toggle ${guessMode ? "active" : ""}`} onClick={onToggleGuess} disabled={disabled} aria-pressed={guessMode} aria-keyshortcuts="Space" aria-label={label} title={label}>
          <span className="guess-toggle-icon" aria-hidden="true">{guessMode ? <EyeOff size={16} /> : <Eye size={16} />}</span>
          <span className="guess-toggle-label">{guessMode ? tr("rv.showMoves") : tr("rv.hideMoves")}</span>
          <span className="guess-toggle-switch" aria-hidden="true" />
        </button>
      )}
      <span className="live-engine-name" title={tr("rv.engineTitle")}><span className="live-engine-status" aria-hidden="true" />Stockfish</span>
      <span className="live-engine-depth" title={tr("rv.depthTitle")}>{tr("rv.depth", { depth })}</span>
    </div>
  );
}
