import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, CornerUpLeft } from "lucide-react";
import { onPress } from "../../lib/press";
import { tr } from "../../i18n";

type LineNavBarProps = {
  onPrevious: () => void;
  onNext: () => void;
  /** Held press: called continuously (must read the up-to-date state). By default, the same step as the press. */
  repeatPrevious?: () => void;
  repeatNext?: () => void;
  canPrevious: boolean;
  canNext: boolean;
  /** « Retour à la partie », « Retour à l'exercice »…: leaves the variation. */
  returnLabel?: string;
  /** Absent: no « back » button (navigation in the game or the position itself, not in a variation). */
  onReturn?: () => void;
  /** The next arrow pulses: the line has just been opened and nothing yet shows that it advances with a finger. */
  cueNext?: boolean;
  /** Where we are in the variation (« 3/8 »). */
  counter?: string;
  /** Arrow labels (screen readers, tooltip). */
  previousLabel?: string;
  nextLabel?: string;
  /** Control placed after the bar (the Position screen's menu, for example). */
  children?: ReactNode;
};

/**
 * Navigation in a variation, the same in the Review, Training and Position: ↩ ‹ n/total ›, like the phone's move strip
 * (↩ on the left, arrows on either side). The bar is a grid; the screen places it where it keeps its buttons.
 */
export default function LineNavBar({
  onPrevious, onNext, repeatPrevious, repeatNext, canPrevious, canNext, cueNext, returnLabel, onReturn, counter,
  previousLabel = tr("rv.prevHalfMove"), nextLabel = tr("rv.nextHalfMove"), children,
}: LineNavBarProps) {
  return (
    <div className={`line-nav${children ? " has-extra" : ""}${onReturn ? "" : " no-return"}`}>
      {onReturn && (
        <button type="button" className="line-nav-return" title={tr("rv.withBackspace", { label: returnLabel ?? "" })} aria-label={returnLabel} aria-keyshortcuts="Backspace" onClick={onReturn}>
          <CornerUpLeft size={20} aria-hidden="true" />
        </button>
      )}
      <button type="button" className="line-nav-step" title={`${previousLabel} (←)`} aria-label={previousLabel} aria-keyshortcuts="ArrowLeft" {...onPress(onPrevious, { repeat: repeatPrevious ?? onPrevious })} disabled={!canPrevious}>
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <span className="line-nav-counter" aria-live="polite">{counter}</span>
      <button type="button" className={`line-nav-step${cueNext && canNext ? " step-cue" : ""}`} title={`${nextLabel} (→)`} aria-label={nextLabel} aria-keyshortcuts="ArrowRight" {...onPress(onNext, { repeat: repeatNext ?? onNext })} disabled={!canNext}>
        <ChevronRight size={20} aria-hidden="true" />
      </button>
      {children}
    </div>
  );
}
