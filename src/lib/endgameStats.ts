/** Average loss in the endgame, by endgame type (queens, rooks, bishops, knights, minor pieces, pawns). */

import { lbl } from "../i18n/labels";
import { L } from "./hints/core";
import { matchesWeakness, openingMoveLoss, type PlayerGameSample } from "./diagnostic";
import { positionKeyOf } from "./adaptive";

export type EndgameType = "queens" | "rooks" | "bishops" | "knights" | "minor" | "pawns";

export const ENDGAME_LABELS: Record<EndgameType, string> = {
  queens: "Finale de dames",
  rooks: "Finale de tours",
  bishops: "Finale de fous",
  knights: "Finale de cavaliers",
  minor: "Finale de pièces mineures",
  pawns: "Finale de pions",
};

/** At least two games of the same endgame type, and a loss above the engine noise, to talk about it. */
export const ENDGAME_MIN_GAMES = 2;
export const ENDGAME_COST_MIN_PAWNS = 0.3;

/** Type from the heaviest piece still on the board (both sides): queens, then rooks, then bishops and/or knights, otherwise pawns. */
export function endgameTypeOf(fen: string): EndgameType {
  const placement = fen.split(" ")[0] ?? "";
  const has = (letters: string) => [...placement].some((char) => letters.includes(char));
  if (has("qQ")) return "queens";
  if (has("rR")) return "rooks";
  const bishops = has("bB");
  const knights = has("nN");
  if (bishops && knights) return "minor";
  if (bishops) return "bishops";
  return knights ? "knights" : "pawns";
}

export type EndgameStat = {
  type: EndgameType;
  label: string;
  games: number;
  /** Mistakes (inaccuracies included) played in the endgame, per game. */
  errorsPerGame: number;
  /** Average loss per game, in pawns, on your endgame moves (mates set aside). */
  lossPawns: number;
  /** Position keys (`positionKeyOf`) of your endgame mistakes of this type, to find them again in the exercises. */
  keys: string[];
};

/** A game's type is that of the position where it enters the endgame (before your first endgame move). */
export function computeEndgameStats(samples: PlayerGameSample[]): EndgameStat[] {
  const groups = new Map<EndgameType, PlayerGameSample[]>();
  for (const sample of samples) {
    const first = sample.moves.find((item) => item.phase === "endgame");
    if (!first) continue;
    const type = endgameTypeOf(first.move.fenBefore);
    groups.set(type, [...(groups.get(type) ?? []), sample]);
  }
  const stats: EndgameStat[] = [];
  for (const [type, group] of groups) {
    if (group.length < ENDGAME_MIN_GAMES) continue;
    const moves = group.flatMap((sample) => sample.moves.filter((item) => item.phase === "endgame"));
    const errors = moves.filter((item) => matchesWeakness("endgame", item));
    const lossCp = moves.reduce((sum, item) => sum + openingMoveLoss(item.move), 0);
    stats.push({
      type,
      label: lbl(ENDGAME_LABELS[type]),
      games: group.length,
      errorsPerGame: errors.length / group.length,
      lossPawns: lossCp / 100 / group.length,
      keys: [...new Set(errors.map(({ move }) => positionKeyOf(move)))],
    });
  }
  return stats.sort((first, second) => second.games - first.games || first.label.localeCompare(second.label));
}

/** The endgame type that costs the most pawns on average, if that cost exceeds the noise. */
export function costliestEndgame(stats: EndgameStat[]): EndgameStat | null {
  const worst = stats.reduce<EndgameStat | null>((best, stat) => (!best || stat.lossPawns > best.lossPawns ? stat : best), null);
  return worst && worst.lossPawns >= ENDGAME_COST_MIN_PAWNS ? worst : null;
}

/** « Your rook endgame costs you 0.9 pawn on average ». */
export function endgameCostLine(stat: EndgameStat): string {
  const pawns = stat.lossPawns.toFixed(1);
  return L(
    `Ta ${stat.label.toLowerCase()} te coûte ${pawns.replace(".", ",")} ${stat.lossPawns >= 2 ? "pions" : "pion"} en moyenne`,
    `Your ${stat.label.toLowerCase()} costs you ${pawns} ${pawns === "1.0" ? "pawn" : "pawns"} on average`,
  );
}
