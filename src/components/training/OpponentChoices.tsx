import type { OpponentChoice } from "../../lib/hints";
import { avoidOverlaps, labelShifts, spreadOffsets } from "../../lib/arrowGeometry";
import { BestMovesArrows } from "../review/BoardOverlays";

// The answers that have an arrow, in order: also the letter written on it.
const ARROW_LETTERS = ["A", "B", "C"];

// The colour links an answer to its arrow, it does not say whether the answer is right.
// Three colours: at most A, B and C are drawn, “?” never is. Each theme picks the three that stand out on its own squares.
export const ARROW_COLORS = ["var(--arrow-choice, #1e90ff)", "var(--arrow-choice-2, #ff6a00)", "var(--arrow-choice-3, #f03ec8)"];

/** One arrow per answer, in the colour and with the letter of its button; `only` keeps just one, that of the answer given. */
export function OpponentArrows({ choices, only, orientation, highlighted = null }: { choices: OpponentChoice[]; only?: OpponentChoice; orientation: "white" | "black"; /** Index of the hovered answer: the other arrows fade. */ highlighted?: number | null }) {
  const length = (uci: string) => Math.hypot(uci.charCodeAt(2) - uci.charCodeAt(0), uci.charCodeAt(3) - uci.charCodeAt(1));
  // The longest first: a short arrow placed on the same line (same starting square) stays visible above.
  // An answer played outside the list keeps its arrow. It carries no letter.
  const list = only && !choices.includes(only) ? [...choices, only] : choices;
  const shown = list
    .map((choice, index) => ({ choice, index }))
    .filter(({ choice }) => choice.uci && (!only || only === choice))
    .sort((a, b) => length(b.choice.uci!) - length(a.choice.uci!));
  // Each arrow has its colour hence its layer: the gap between aligned arrows (same start, same direction) is computed here, for all of them together.
  const offsets = spreadOffsets(shown.map(({ choice, index }) => ({ uci: choice.uci!, rank: index })));
  // Different pieces along the same line (a queen's arrow and the last leg of a knight's L): the knight takes its other route, straight arrows move apart.
  const avoid = avoidOverlaps(shown.map(({ choice }) => choice.uci!), offsets);
  const labelled = shown.filter(({ choice }) => choices.includes(choice));
  const shifts = labelShifts(labelled.map(({ choice }) => ({ uci: choice.uci!, offset: offsets.get(choice.uci!) ?? avoid.offsets.get(choice.uci!) ?? 0, bend: avoid.bend.has(choice.uci!) })), 1);
  // The letters in a second pass: an arrow crossing another one never covers its letter.
  return <>{(["shapes", "labels"] as const).flatMap((layer) => shown.map(({ choice, index }) => <BestMovesArrows key={`${layer}-${choice.uci}`} layer={layer} orientation={orientation} highlightedRank={highlighted === null || highlighted === index ? null : -1} color={ARROW_COLORS[index]} arrows={[{ uci: choice.uci!, rank: 1, pure: true, label: choices.includes(choice) ? ARROW_LETTERS[index] : undefined, labelShift: shifts[labelled.findIndex((item) => item.choice === choice)], offset: offsets.get(choice.uci!) ?? avoid.offsets.get(choice.uci!) ?? 0, bend: avoid.bend.has(choice.uci!) }]} />))}</>;
}
