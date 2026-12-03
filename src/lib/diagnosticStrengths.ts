import { lbl } from "../i18n/labels";
import type { ReviewMove, TacticalMotifType } from "./types";
import type { PlayerGameSample, TacticStrength } from "./diagnosticTypes";
import { hasMotif } from "./diagnosticMoves";

/* ------------------------------------------------------------------ points forts */

/** Motifs that the player's move CREATES (the threat is not a result: « back-rank-threat » and « missed-mate » are excluded). */
export const STRENGTH_LABELS: Partial<Record<TacticalMotifType, string>> = {
  fork: "Fourchettes",
  pin: "Clouages",
  skewer: "Enfilades",
  "discovered-attack": "Attaques à la découverte",
  "discovered-check": "Échecs à la découverte",
  "trapped-piece": "Pièces piégées",
  overload: "Surcharges",
  deflection: "Déviations",
  removal: "Éliminations du défenseur",
  "double-check": "Doubles échecs",
  "back-rank-mate": "Mats du couloir",
};
const STRENGTH_CLASSES = new Set<ReviewMove["classification"]>(["brilliant", "great", "best", "excellent"]);

/**
 * Motifs detected on the player's very good moves (never those that leave a piece en prise).
 * These are careful geometric detections: they show what the player can create, without proving a gain.
 */
export function computeStrengths(samples: PlayerGameSample[]): TacticStrength[] {
  const counts = new Map<TacticalMotifType, { count: number; games: Set<string> }>();
  for (const sample of samples) {
    for (const { move } of sample.moves) {
      if (!STRENGTH_CLASSES.has(move.classification) || hasMotif(move, "hanging-piece")) continue;
      for (const type of new Set((move.tacticalMotifs ?? []).map((motif) => motif.type))) {
        if (!STRENGTH_LABELS[type]) continue;
        const entry = counts.get(type) ?? { count: 0, games: new Set<string>() };
        entry.count++;
        entry.games.add(sample.gameId);
        counts.set(type, entry);
      }
    }
  }
  return [...counts.entries()]
    .map(([type, { count, games }]) => ({ type, label: lbl(STRENGTH_LABELS[type] as string), count, games: games.size }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
