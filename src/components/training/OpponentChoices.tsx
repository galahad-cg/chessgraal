import type { OpponentChoice } from "../../lib/hints";
import { avoidOverlaps, BestMovesArrows, spreadOffsets } from "../review/BoardOverlays";

// Neither red nor green: the colour links an answer to its arrow, it does not say whether the answer is right.
// Three colours: at most A, B and C are drawn, « ? » never is.
export const ARROW_COLORS = ["var(--arrow-choice, #4aa8ff)", "#f5a524", "#e0709f"];

/** One arrow per answer, in the colour of its button; `only` keeps just one, that of the answer given. */
export function OpponentArrows({ choices, only, orientation, highlighted = null }: { choices: OpponentChoice[]; only?: OpponentChoice; orientation: "white" | "black"; /** Index of the hovered answer: the other arrows fade. */ highlighted?: number | null }) {
  const length = (uci: string) => Math.hypot(uci.charCodeAt(2) - uci.charCodeAt(0), uci.charCodeAt(3) - uci.charCodeAt(1));
  // The longest first: a short arrow placed on the same line (same starting square) stays visible above.
  // An answer played outside the list keeps its arrow. No letter on the board: the colour links the arrow to its button.
  const list = only && !choices.includes(only) ? [...choices, only] : choices;
  const shown = list
    .map((choice, index) => ({ choice, index }))
    .filter(({ choice }) => choice.uci && (!only || only === choice))
    .sort((a, b) => length(b.choice.uci!) - length(a.choice.uci!));
  // Each arrow has its colour hence its layer: the gap between aligned arrows (same start, same direction) is computed here, for all of them together.
  const offsets = spreadOffsets(shown.map(({ choice, index }) => ({ uci: choice.uci!, rank: index })));
  // Different pieces along the same line (a queen's arrow and the last leg of a knight's L): the knight takes its other route, straight arrows move apart.
  const avoid = avoidOverlaps(shown.map(({ choice }) => choice.uci!), offsets);
  return <>{shown.map(({ choice, index }) => <BestMovesArrows key={choice.uci} orientation={orientation} highlightedRank={highlighted === null || highlighted === index ? null : -1} color={ARROW_COLORS[index]} arrows={[{ uci: choice.uci!, rank: 1, offset: offsets.get(choice.uci!) ?? avoid.offsets.get(choice.uci!) ?? 0, bend: avoid.bend.has(choice.uci!) }]} />)}</>;
}
