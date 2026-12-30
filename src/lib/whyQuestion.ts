/** After a success: “What is the tactical theme?”, the solution's motif among three other established motifs. */
import { lineFork } from "./deflection";
import type { OpponentChoice } from "./hints";
import { solvedThemes, themeLabel, type TacticThemeId } from "./tacticThemes";
import type { ReviewMove } from "./types";

/** `answer`: the right motif, named in the verdict of a wrong answer. */
export type WhyQuestion = { choices: OpponentChoice[]; answer: string };

// Mate is visible on the board and “Exposed king” is about the player's king: neither makes a question.
const NOT_ASKED: TacticThemeId[] = ["mate", "exposed-king"];
// Decoys: the motifs that are really confused with each other, not those that the position contradicts from the start (promotion, back rank).
const DECOYS: TacticThemeId[] = ["fork", "pin", "skewer", "discovered", "double-check", "intermezzo", "hanging", "trapped", "overload", "deflection", "attraction", "removal"];
const SPECIFIC: TacticThemeId[] = ["skewer", "pin", "discovered"];
const MATES: TacticThemeId[] = ["mate", "back-rank", "smothered"];

const seeded = (seed: string) => [...seed].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);

/**
 * Null without a recognised motif (or a mate alone): nothing to ask; nor when the motif is already known (among `known`: theme announced
 * at the top of the exercise or given by the signal question; problem chosen by theme). The solution's other motifs never serve as decoys.
 */
export function whyQuestion(move: ReviewMove, ...known: (string | null | undefined)[]): WhyQuestion | null {
  const themes = solvedThemes(move);
  const asked = themes.filter((id) => !NOT_ASKED.includes(id));
  // What is taught comes before what accompanies it: pin, skewer and discovered attack before the incidental fork, and the piece en prise (the motif of every gain) last.
  // The defensive move (the mistake ignored a threat) comes before everything: it is what the exercise teaches to see. So does an endgame puzzle, whose capture on the way is not the theme.
  const rank = (id: TacticThemeId) => (id === "defense" || id === "endgame" ? -1 : SPECIFIC.includes(id) ? 0 : id === "hanging" ? 2 : 1);
  const answer = [...asked].sort((a, b) => rank(a) - rank(b))[0];
  if (!answer || answer === move.puzzle?.theme || known.includes(answer)) return null;
  const seed = seeded(`${move.fenBefore}${move.bestUci ?? ""}`);
  // A fork further on in the line is not the motif of the move, but it is no wrong answer either.
  const laterFork = move.pv && lineFork(move.fenBefore, move.pv) ? ["fork" as const] : [];
  const excluded = new Set<TacticThemeId>([...themes, ...laterFork, ...(themes.some((id) => MATES.includes(id)) ? MATES : [])]);
  const decoys = DECOYS.filter((id) => !excluded.has(id))
    .map((id) => ({ id, rank: seeded(`${seed}${id}`) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3)
    .map(({ id }) => id);
  if (decoys.length < 3) return null;
  const choices = [answer, ...decoys]
    .map((id) => ({ choice: { text: themeLabel(move, id), correct: id === answer }, rank: seeded(`${id}${seed}`) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ choice }) => choice);
  return { choices, answer: themeLabel(move, answer) };
}
