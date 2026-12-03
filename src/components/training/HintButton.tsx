import type { ReactNode } from "react";
import KeyCap from "../KeyCap";
import { ActionIcon } from "./ExerciseFeedback";
import { L } from "../../lib/hints/core";

/**
 * « Indice n/total [I] » button: the same in exercises, openings and traps (light bulb, eye when the next click gives the solution,
 * I key). The shortcut is triggered by `useActionShortcuts` on the buttons' container.
 * `given`: hints already given; `total`: number of hints; `solution`: the next click shows the solution (eye icon).
 */
export default function HintButton({ given, total, solution = false, disabled, title, onClick, suffix }: {
  given: number;
  total: number;
  solution?: boolean;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
  /** After the counter: a countdown before the hint unlocks, for example. */
  suffix?: ReactNode;
}) {
  return (
    <button type="button" className="secondary-button" title={title} aria-keyshortcuts="I" onClick={onClick} disabled={disabled}>
      <ActionIcon name={solution ? "solution" : "hint"} />
      {`${L("Indice", "Hint")} ${given}/${total}`}
      {suffix}
      <KeyCap>I</KeyCap>
    </button>
  );
}
