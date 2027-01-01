import { useContext } from "react";
import { createPortal } from "react-dom";
import { NotebookPen } from "lucide-react";
import CloseButton from "../CloseButton";
import { BackTitleSlot } from "../training/SessionHeading";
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
/** Phone: the note of the displayed move, at the right end of the back band (the long press on a move stays). */
export function MoveNoteButton({ label, noted, onOpen }: { label: string; noted: boolean; onOpen: () => void }) {
  const slot = useContext(BackTitleSlot);
  if (!slot) return null;
  return createPortal(
    <button type="button" className={noted ? "back-bar-button heading-action is-noted" : "back-bar-button heading-action"} aria-label={label} title={label} onClick={onOpen}><NotebookPen size={18} aria-hidden="true" /></button>,
    slot,
  );
}

export function GestureHint({ tip, onDismiss }: { tip: GestureTip; onDismiss: () => void }) {
  return (
    <div className="review-gesture-hint" role="note" aria-label={tr("rv.gestures.title")}>
      <GestureDemo tip={tip} />
      <p>{tr(`rv.gestures.${tip}`)}</p>
      <CloseButton className="gesture-hint-close" label={tr("rv.gestures.ok")} onClick={onDismiss} />
    </div>
  );
}

/** Progress of the game's analysis, with the button to stop it. */
export function AnalysisProgress({ progress, onStop }: { progress: { done: number; total: number; label: string }; onStop: () => void }) {
  return (
    <div className="review-analysis-progress">
      <span role="status" aria-live="polite" title={progress.label}>{progress.label}</span>
      {progress.total > 0 && <progress max={progress.total} value={progress.done} aria-label={tr("rv.progressAria")} />}
      <button type="button" className="tertiary-button" onClick={onStop}>{tr("rv.stop")}</button>
    </div>
  );
}

/** Banner under the navigation: “Masquer les coups” mode, engine and depth. */
export function LiveEngineBar({
  guessMode,
  disabled,
  depth,
  onToggleGuess,
  hint,
}: {
  guessMode: boolean;
  /** Help text in place of the switch (the latter is unusable during a variation). */
  hint?: string | null;
  disabled: boolean;
  depth: number;
  onToggleGuess: () => void;
}) {
  const label = tr("rv.hideMovesVerdict");
  return (
    <div className="live-engine-bar">
      {hint ? <span className="live-engine-hint" role="status">{hint}</span> : (
        <label className="guess-toggle" title={label}>
          <span>{tr("rv.hideMoves")}</span>
          <input type="checkbox" className="switch" checked={guessMode} onChange={onToggleGuess} disabled={disabled} aria-keyshortcuts="Space" aria-label={label} />
        </label>
      )}
      <span className="live-engine-name" title={tr("rv.engineTitle")}><span className="live-engine-status" aria-hidden="true" />Stockfish</span>
      <span className="live-engine-depth" title={tr("rv.depthTitle")}>{tr("rv.depth", { depth })}</span>
    </div>
  );
}
