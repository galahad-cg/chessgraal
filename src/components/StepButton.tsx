import { ChevronLeft, ChevronRight } from "lucide-react";
import { onPress } from "../lib/press";
import { tr } from "../i18n";

type StepButtonProps = {
  direction: "previous" | "next";
  onStep: () => void;
  /** Held press: called continuously (must read the up-to-date state). Without it, holding does not repeat. */
  repeat?: () => void;
  disabled?: boolean;
  /** The arrow pulses: the line has just been opened and nothing yet shows that it advances. */
  cue?: boolean;
  /** Screen readers and tooltip; « previous / next move » by default. */
  label?: string;
  /** The Review's next arrow: the one the first-use spotlight points at. */
  spotlight?: boolean;
};

/**
 * The ‹ › move arrow, the only one of the app: move strips, Review, variation bar and exercise free play.
 * Its look lives in one CSS rule (`button.step-button`): screens place it, they never restyle it.
 */
export default function StepButton({ direction, onStep, repeat, disabled, cue, label, spotlight }: StepButtonProps) {
  const previous = direction === "previous";
  const name = label ?? tr(previous ? "position.prevMove" : "position.nextMove");
  const Icon = previous ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      className={`step-button${cue && !disabled ? " step-cue" : ""}`}
      data-nav={spotlight ? "next" : undefined}
      title={`${name} (${previous ? "←" : "→"})`}
      aria-label={name}
      aria-keyshortcuts={previous ? "ArrowLeft" : "ArrowRight"}
      {...onPress(onStep, { repeat })}
      disabled={disabled}
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}
