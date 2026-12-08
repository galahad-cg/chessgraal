import { Check } from "lucide-react";
import { L } from "../../lib/hints/core";

/**
 * Step cue shown above the exercise buttons around the preliminary questions:
 * 1 · pick an answer (A, B, C or « ? »), 2 · draw the checks and captures as arrows on the board, then confirm, 3 · play the move
 * (without arrows to draw: 1 · pick an answer, 2 · play the move).
 * `step` is the one in progress; the previous ones are shown as done.
 */
export default function ExerciseSteps({ step, mobile, withArrows = true }: { step: 1 | 2 | 3; mobile: boolean; /** No checks or captures to draw: two steps only, « Play the move » being the second. */ withArrows?: boolean }) {
  const items: Array<{ n: 1 | 2 | 3; label: string; hint?: string }> = [
    { n: 1 as const, label: L("Choisis une réponse", "Pick an answer") },
    ...(withArrows ? [{ n: 2 as const, label: L("Trace les flèches", "Draw arrows"), hint: mobile ? L("(appui long)", "(long press)") : L("(clic droit)", "(right click)") }] : []),
    { n: withArrows ? 3 as const : 2 as const, label: L("Joue le coup", "Play the move") },
  ];
  return (
    <ol className="exercise-steps" aria-label={L("Étapes de l’exercice", "Exercise steps")}>
      {items.map(({ n, label, hint }) => (
        <li key={n} className="exercise-step" data-state={n < step ? "done" : n === step ? "current" : "todo"} aria-current={n === step ? "step" : undefined}>
          <span className="exercise-step-num" aria-hidden="true">{n < step ? <><Check className="exercise-step-check" size={12} strokeWidth={3} /><span className="exercise-step-n">{n}</span></> : n}</span>
          <span className="exercise-step-label">{label}{hint && <> <span className="exercise-step-hint">{hint}</span></>}</span>
        </li>
      ))}
    </ol>
  );
}
