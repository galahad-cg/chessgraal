import { useEffect, useMemo, useRef } from "react";
import { tr } from "../i18n";
import { lifeEffect, lifeFromScore, moveDelta, type LifeEffect, type MoveDelta } from "../lib/galahadLife";
import type { ReviewResult } from "../lib/types";
import type { LifeReactionValue } from "../components/review/GalahadReactions";

/**
 * Galahad's state (the followed player's chance of winning) at the displayed Review position, and reaction to the move just advanced.
 * The reaction plays only when advancing one move in the game: going back, jumping to a move or browsing a variation is silent,
 * except arriving at the final checkmate, celebrated (or suffered) anyway.
 * `evaluation`: displayed score (White's point of view), which also follows the variations.
 */
export function useGalahadLife(result: ReviewResult, index: number, playerColor: "w" | "b", evaluation: number | undefined, inVariation: boolean): LifeReactionValue & { delta: MoveDelta | null } {
  const previous = useRef({ index, inVariation });
  const life = useMemo(() => lifeFromScore(evaluation, playerColor), [evaluation, playerColor]);
  /** Effect of the move played at `index` on the followed player, whatever the way of getting there. */
  const playedEffect = (): LifeEffect | null => {
    const move = result.moves[index - 1];
    if (!move) return null;
    // Initial position: equality, as on the bar (the side-to-move advantage returned by Stockfish is only an artefact).
    const scoreBefore = index - 1 === 0 ? 0 : result.evaluationsWhitePov[index - 1];
    return lifeEffect(lifeFromScore(scoreBefore, playerColor), lifeFromScore(result.evaluationsWhitePov[index], playerColor), move.color === playerColor, (n) => tr("life.mateIn", { n }));
  };
  // Bubble badge: it follows the displayed move, advancing as well as going back or jumping; not in a variation.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const delta = useMemo(() => (inVariation ? null : moveDelta(playedEffect())), [result, index, playerColor, inVariation]);
  const effect = useMemo(() => {
    const before = previous.current;
    // Mate is a moment of its own: it is celebrated (or suffered) whatever the way of getting there (arrow, jump to the end, move list).
    if (!inVariation && !before.inVariation && index !== before.index && index === result.moves.length && (life.state === "won" || life.state === "mated")) return { kind: life.state, text: null, at: Date.now() };
    if (inVariation || before.inVariation || index !== before.index + 1) return null;
    return playedEffect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, index, playerColor, inVariation, life.state]);
  useEffect(() => { previous.current = { index, inVariation }; });
  return useMemo(() => ({ life, effect, delta }), [life, effect, delta]);
}
