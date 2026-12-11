import { useMemo } from "react";
import { lifeFromScore } from "../lib/galahadLife";
import { whitePovScore } from "../lib/reviewFormat";
import type { LifeReactionValue } from "../components/review/GalahadReactions";

/** Galahad's reaction when the displayed position is a checkmate: victory if `playerColor` mated, fall if they are mated. Null otherwise. */
export function useMateReaction(mated: boolean, fen: string, playerColor: "w" | "b"): LifeReactionValue | null {
  return useMemo(() => {
    if (!mated) return null;
    const won = fen.split(" ")[1] !== playerColor;
    return { life: lifeFromScore(whitePovScore(-100000, fen), playerColor), effect: { kind: won ? "won" : "mated", text: null, at: Date.now() } };
  }, [mated, fen, playerColor]);
}
