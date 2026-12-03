import { Eye, EyeOff, X } from "lucide-react";
import type { useSlotSwipe } from "../../lib/slotSwipe";
import { tr } from "../../i18n";

/** Gesture help, shown on mobile until the first swipe on Galahad or long press on a move (or on closing). */
export function GestureHint({ coach, onDismiss }: { /** Galahad's slot displayed (Comments enabled): swipe on his bubble. */ coach: boolean; onDismiss: () => void }) {
  return (
    <div className="review-gesture-hint" role="note" aria-label={tr("rv.gestures.title")}>
      <ul>
        <li><span aria-hidden="true">↗</span> {tr("rv.gestures.arrows")}</li>
        {coach && <li><span aria-hidden="true">⇆</span> {tr("rv.gestures.slot")}</li>}
        <li><span aria-hidden="true">✎</span> {tr("rv.gestures.note")}</li>
      </ul>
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
