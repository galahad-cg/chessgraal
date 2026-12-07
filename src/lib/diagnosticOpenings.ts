/** Opening statistics: score, cost in pawns and leaving theory through a mistake. */
import type { ReviewMove } from "./types";
import { positionKeyOf } from "./adaptive";
import { getActiveLanguage } from "../i18n";
import { matchOpening, fenPositionKey, openingName, type OpeningTable } from "./openings";
import { frenchSan } from "./reviewFormat";
import type { PlayerGameSample } from "./diagnosticTypes";
import { isError } from "./diagnosticMoves";

export type OpeningStat = {
  opening: string;
  color: "w" | "b";
  games: number;
  wins: number;
  draws: number;
  losses: number;
  /** Points scored / games (win 1, draw 0.5), in %. */
  scorePct: number;
  /** Mistakes (inaccuracies included) played during the opening phase, per game. */
  openingErrorsPerGame: number;
  /**
   * Average loss per game, in pawns, over the first 10 moves (opening phase): sum of the losses of your opening
   * moves, divided by the number of games. Moves tied to a mate are set aside (a mate is not a value in centipawns).
   */
  openingLossPawns: number;
  /** At least two games, a low score and frequent mistakes from the opening. */
  toWork: boolean;
};

export const OPENING_MIN_GAMES = 2;
/** Average opening loss (pawns) below which we do not talk about a cost: engine noise. */
export const OPENING_COST_MIN_PAWNS = 0.3;

/** Loss in centipawns of a move for the opening total; 0 if a mate is involved. */
export function openingMoveLoss(move: ReviewMove): number {
  if (move.evalBeforeMate != null || move.evalAfterMate != null) return 0;
  return Math.max(0, move.cpLoss);
}

/** The opening that costs the most pawns on average, if that cost exceeds the noise. */
export function costliestOpening(stats: OpeningStat[]): OpeningStat | null {
  const worst = stats.reduce<OpeningStat | null>((best, stat) => (!best || stat.openingLossPawns > best.openingLossPawns ? stat : best), null);
  return worst && worst.openingLossPawns >= OPENING_COST_MIN_PAWNS ? worst : null;
}

const FEMININE_OPENING_WORDS = new Set([
  "défense", "partie", "ouverture", "attaque", "variante", "sicilienne", "française", "anglaise", "italienne", "espagnole",
  "russe", "scandinave", "hollandaise", "slave", "indienne", "viennoise", "écossaise",
]);

/** « Your Philidor Defence costs you 0.6 pawn on average »: the cost of an opening, in plain French. */
export function openingCostLine(stat: OpeningStat): string {
  if (getActiveLanguage() !== "fr") {
    const value = stat.openingLossPawns.toFixed(1);
    return `Your ${openingName(stat.opening)} costs you ${value} ${value === "1.0" ? "pawn" : "pawns"} on average`;
  }
  const pawns = stat.openingLossPawns.toFixed(1);
  const name = openingName(stat.opening);
  const first = name.split(/[\s-]/)[0]?.toLowerCase() ?? "";
  const owner = FEMININE_OPENING_WORDS.has(first) ? "Ta" : "Ton";
  return `${owner} ${name} te coûte ${pawns} ${stat.openingLossPawns >= 2 ? "pions" : "pion"} en moyenne`;
}

export type TheoryExitStat = {
  opening: string;
  color: "w" | "b";
  /** Games where your move, the first one out of theory, is a mistake. */
  exits: number;
  /** Games of this opening (same side). */
  games: number;
  /** Move number of the most frequent exit. */
  moveNumber: number;
  /** Known moves from this position (English SAN). */
  continuations: string[];
  /** Position keys (`positionKeyOf`) of your faulty exit moves, to find them again in the exercises. */
  keys: string[];
};

export const THEORY_EXIT_MIN = 2;

/** The opening where you most often leave theory through a mistake (at least two games), with the most frequent exit. */
export function costliestTheoryExit(samples: PlayerGameSample[], table: OpeningTable): TheoryExitStat | null {
  type Group = { opening: string; color: "w" | "b"; games: number; keys: Set<string>; exits: Map<string, { count: number; ply: number; continuations: string[] }> };
  const groups = new Map<string, Group>();
  for (const sample of samples) {
    if (!sample.opening) continue;
    const key = `${sample.color}|${sample.opening}`;
    const group = groups.get(key) ?? { opening: sample.opening, color: sample.color, games: 0, keys: new Set<string>(), exits: new Map() };
    group.games += 1;
    groups.set(key, group);
    // The player's moves and the positions before them give almost the whole game: `fens[ply - 1]` = position after this half-move.
    const maxPly = sample.moves.reduce((max, { move }) => Math.max(max, move.ply), 0);
    const fens = Array.from({ length: maxPly }, () => "");
    for (const { move } of sample.moves) {
      fens[move.ply - 1] = move.fenAfter;
      if (move.ply >= 2) fens[move.ply - 2] ||= move.fenBefore;
    }
    const book = matchOpening(fens, table);
    const exit = book && sample.moves.find(({ move }) => move.ply === book.lastTheoryPly + 1);
    if (!book || !exit || !isError(exit.move)) continue;
    const spot = fenPositionKey(fens[book.lastTheoryPly - 1]);
    group.keys.add(positionKeyOf(exit.move));
    const known = group.exits.get(spot);
    group.exits.set(spot, { count: (known?.count ?? 0) + 1, ply: exit.move.ply, continuations: book.continuations });
  }
  let best: TheoryExitStat | null = null;
  for (const group of groups.values()) {
    const exits = [...group.exits.values()].reduce((sum, spot) => sum + spot.count, 0);
    if (exits < THEORY_EXIT_MIN) continue;
    if (best && (exits < best.exits || (exits === best.exits && exits / group.games <= best.exits / best.games))) continue;
    const usual = [...group.exits.values()].sort((first, second) => second.count - first.count)[0];
    best = { opening: group.opening, color: group.color, exits, games: group.games, moveNumber: Math.ceil(usual.ply / 2), continuations: usual.continuations, keys: [...group.keys] };
  }
  return best;
}

/** « Your Italian Game: you leave theory through a mistake in 2 games out of 3, at move 4. The known variations continue with Be7 or Bc5. » */
export function theoryExitLine(stat: TheoryExitStat): string {
  if (getActiveLanguage() !== "fr") {
    const shownEn = stat.continuations.slice(0, 3);
    const listedEn = shownEn.length > 1 ? `${shownEn.slice(0, -1).join(", ")} or ${shownEn[shownEn.length - 1]}` : shownEn[0];
    return `Your ${openingName(stat.opening)}: you leave theory with a mistake in ${stat.exits} of ${stat.games} games, at move ${stat.moveNumber}.${listedEn ? ` Known variations continue with ${listedEn}.` : ""}`;
  }
  const name = openingName(stat.opening);
  const first = name.split(/[\s-]/)[0]?.toLowerCase() ?? "";
  const owner = FEMININE_OPENING_WORDS.has(first) ? "Ta" : "Ton";
  const shown = stat.continuations.slice(0, 3);
  const listed = shown.length > 1 ? `${shown.slice(0, -1).join(", ")} ou ${shown[shown.length - 1]}` : shown[0];
  const known = listed ? ` Les variantes connues continuent par ${frenchSan(listed)}.` : "";
  return `${owner} ${name} : tu quittes la théorie par une erreur dans ${stat.exits} parties sur ${stat.games}, au coup ${stat.moveNumber}.${known}`;
}

export function computeOpeningStats(samples: PlayerGameSample[]): OpeningStat[] {
  const groups = new Map<string, PlayerGameSample[]>();
  for (const sample of samples) {
    if (!sample.opening) continue;
    const key = `${sample.color}|${sample.opening}`;
    groups.set(key, [...(groups.get(key) ?? []), sample]);
  }
  const stats: OpeningStat[] = [];
  for (const group of groups.values()) {
    if (group.length < OPENING_MIN_GAMES) continue;
    const wins = group.filter((sample) => sample.result === "win").length;
    const draws = group.filter((sample) => sample.result === "draw").length;
    const losses = group.filter((sample) => sample.result === "loss").length;
    const known = wins + draws + losses;
    const scorePct = known ? Math.round(((wins + draws / 2) / known) * 100) : 0;
    const errors = group.reduce((sum, sample) => sum + sample.moves.filter((item) => item.phase === "opening" && isError(item.move)).length, 0);
    const openingErrorsPerGame = errors / group.length;
    const lossCp = group.reduce((sum, sample) => sum + sample.moves.filter((item) => item.phase === "opening").reduce((inner, item) => inner + openingMoveLoss(item.move), 0), 0);
    const openingLossPawns = lossCp / 100 / group.length;
    stats.push({ opening: group[0].opening as string, color: group[0].color, games: group.length, wins, draws, losses, scorePct, openingErrorsPerGame, openingLossPawns, toWork: known >= OPENING_MIN_GAMES && scorePct < 40 && openingErrorsPerGame >= 1 });
  }
  return stats.sort((first, second) => second.games - first.games || first.opening.localeCompare(second.opening));
}
