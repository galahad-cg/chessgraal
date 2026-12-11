import type { ComponentProps } from "react";
import { ANSWER_KEYS, type OpponentChoice } from "../../lib/hints";
import type ExerciseActions from "./ExerciseActions";

export type AnswerButton = NonNullable<ComponentProps<typeof ExerciseActions>["answers"]>[number];

/**
 * Answer buttons of a quiz, placed in the action bar (under Galahad on desktop, under the board on a phone), never in the bubble.
 * `letters`: a letter on its dot when the board shows what each choice stands for (arrow or tinted square, same colour), “?” for the one it does not show;
 * hovering lights it up on the board (`onHover`, null when it ends). `written`: the text in full, when the board shows nothing (tactical theme, arrows turned off).
 */
export function answerButtons(choices: OpponentChoice[], onAnswer: (choice: OpponentChoice) => void, form: "letters" | "written", onHover: (index: number | null) => void): AnswerButton[] {
  return choices.map((choice, index) => {
    const onClick = () => { onHover(null); onAnswer(choice); };
    if (form === "written") return { key: ANSWER_KEYS[index], label: choice.text, text: true, onClick };
    const shown = Boolean(choice.uci || choice.square);
    return {
      key: ANSWER_KEYS[index],
      keyLabel: shown ? undefined : "?",
      label: choice.text,
      onClick,
      onHover: shown ? (on: boolean) => onHover(on ? index : null) : undefined,
    };
  });
}
