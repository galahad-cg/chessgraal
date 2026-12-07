/**
 * Personal diagnosis: recurring weaknesses, fragile phases and trend.
 *
 * This module is deliberately « pure »: it reads neither `localStorage`, nor the engine, nor chess.js. It works
 * only from the already analysed moves (`ReviewMove`) of the followed player, which makes it testable and free of
 * side effects. All the categories below are Chessgraal HEURISTICS based on the classification of moves,
 * the expected-score loss and the motifs already detected; they do not prove the cause of a mistake.
 *
 * Reminder on the motifs of `tactical.ts`: only « piece possibly left en prise » and « missed mate in one »
 * describe a MISTAKE by the player. « Fork », « pin » and « discovered check » describe what their move
 * created; they are never counted as weaknesses, but feed the « strengths » (`computeStrengths`).
 */
import { accuracyFromExpectedLosses, moveExpectedLoss } from "./accuracy";
import { average, round1 } from "./numbers";
import { positionKeyOf } from "./adaptive";
import { getDefaultPlayer } from "./defaultPlayer";
import { L } from "./hints/core";
import {
  MAX_PRIORITIES, MIN_GAMES_FOR_DIAGNOSIS, MIN_NOVEL_SHARE, PHASE_MIN_GAP, PHASE_MIN_MOVES, RECURRENT_MIN_GAMES, RECURRENT_MIN_OCCURRENCES, WINNING_EXPECTED,
  type Diagnosis, type PhaseStat, type PlayerGameSample, type PlayerMove, type Weakness, type WeaknessExample, type WeaknessId,
} from "./diagnosticTypes";
import { gameMetrics, moverExpectedBefore } from "./diagnosticMoves";
import { computeStrengths } from "./diagnosticStrengths";
import { WEAKNESS_META, WEAKNESS_ORDER, matchesWeakness } from "./diagnosticWeaknesses";
import { computeTrend, phaseStats } from "./diagnosticTrends";

// The historical importers go through this module: everything that was moved is re-exported here.
export * from "./diagnosticTypes";
export { gameMetrics, moverExpectedAfter, moverExpectedBefore, type GameMetrics } from "./diagnosticMoves";
export { computeStrengths } from "./diagnosticStrengths";
export * from "./diagnosticSamples";
export * from "./diagnosticOpenings";
export * from "./diagnosticWeaknesses";
export * from "./diagnosticTrends";

/* ------------------------------------------------------------------ diagnostic */

function describeExample(sample: PlayerGameSample, playerMove: PlayerMove, id: WeaknessId): WeaknessExample {
  const { move } = playerMove;
  const number = `${move.moveNumber}${move.color === "w" ? "." : "…"} ${move.san}`;
  const parts: string[] = [number];
  if (id === "missed-mate") parts.push(L("mat en un coup manqué", "missed mate in one"));
  else parts.push(L(`perte estimée ${Math.round(moveExpectedLoss(move))} pts de score attendu`, `estimated loss ${Math.round(moveExpectedLoss(move))} pts of expected score`));
  if (move.bestSan && move.bestSan !== move.san) parts.push(L(`le moteur préférait ${move.bestSan}`, `the engine preferred ${move.bestSan}`));
  return { gameId: sample.gameId, gameLabel: sample.label, move, note: parts.join(" · ") };
}

type Candidate = {
  id: WeaknessId;
  moves: Array<{ sample: PlayerGameSample; playerMove: PlayerMove }>;
  games: number;
  perGame: number;
};

function buildCandidates(samples: PlayerGameSample[], phases: PhaseStat[], overallAccuracy: number | null): Candidate[] {
  const candidates: Candidate[] = [];
  for (const id of WEAKNESS_ORDER) {
    // Phase weaknesses require a clear gap with the overall accuracy and enough observed moves.
    if (id === "opening" || id === "endgame") {
      const stat = phases.find((item) => item.phase === (id === "opening" ? "opening" : "endgame"));
      if (!stat || stat.accuracy === null || overallAccuracy === null) continue;
      if (stat.moves < PHASE_MIN_MOVES || overallAccuracy - stat.accuracy < PHASE_MIN_GAP) continue;
    }
    const moves = samples.flatMap((sample) =>
      sample.moves.filter((playerMove) => matchesWeakness(id, playerMove)).map((playerMove) => ({ sample, playerMove })),
    );
    if (!moves.length) continue;
    candidates.push({
      id,
      moves,
      games: new Set(moves.map(({ sample }) => sample.gameId)).size,
      perGame: moves.length / samples.length,
    });
  }
  return candidates;
}

function isRecurrent(candidate: Candidate): boolean {
  return candidate.moves.length >= RECURRENT_MIN_OCCURRENCES && candidate.games >= RECURRENT_MIN_GAMES;
}

function toWeakness(candidate: Candidate, usedKeys: Set<string>, totalGames: number): Weakness {
  const meta = WEAKNESS_META[candidate.id];
  // Examples: the heaviest first, avoiding those already shown for another priority.
  const ranked = [...candidate.moves].sort(
    (first, second) => moveExpectedLoss(second.playerMove.move) - moveExpectedLoss(first.playerMove.move),
  );
  const fresh = ranked.filter(({ playerMove }) => !usedKeys.has(positionKeyOf(playerMove.move)));
  const chosen = (fresh.length >= 3 ? fresh : [...fresh, ...ranked.filter((item) => !fresh.includes(item))]).slice(0, 3);
  for (const { playerMove } of chosen) usedKeys.add(positionKeyOf(playerMove.move));

  const occurrences = candidate.moves.length;
  return {
    id: candidate.id,
    tier: meta.tier,
    tierLabel: meta.tierLabel,
    title: meta.title,
    summary: L(
      `${occurrences} coup${occurrences > 1 ? "s" : ""} dans ${candidate.games} partie${candidate.games > 1 ? "s" : ""} sur ${totalGames} analysée${totalGames > 1 ? "s" : ""}, ` +
        `soit ${round1(candidate.perGame)} par partie.`,
      `${occurrences} move${occurrences === 1 ? "" : "s"} in ${candidate.games} of ${totalGames} analysed game${totalGames === 1 ? "" : "s"}, ` +
        `or ${round1(candidate.perGame)} per game.`,
    ),
    status: isRecurrent(candidate) ? "recurrent" : "watch",
    occurrences,
    games: candidate.games,
    perGame: round1(candidate.perGame),
    examples: chosen.map(({ sample, playerMove }) => describeExample(sample, playerMove, candidate.id)),
    rule: meta.rule,
    drill: meta.drill,
  };
}

export function collectionProtocol(analyzedGames: number, playerName: string): string[] {
  const name = playerName.trim() || getDefaultPlayer() || L("ton pseudo (à renseigner dans les réglages)", "your username (set it in Settings)");
  return [
    analyzedGames === 0
      ? L(`Aucune partie analysée n'est attribuée à « ${name} » pour l'instant.`, `No analysed game is assigned to “${name}” yet.`)
      : L(
          `Seulement ${analyzedGames} partie(s) analysée(s) pour « ${name} » : le diagnostic en demande au moins ${MIN_GAMES_FOR_DIAGNOSIS}, idéalement 10.`,
          `Only ${analyzedGames} analysed game${analyzedGames === 1 ? "" : "s"} for “${name}”: the diagnosis needs at least ${MIN_GAMES_FOR_DIAGNOSIS}, ideally 10.`,
        ),
    L(
      "Choisis des parties jouées sous le même pseudo et à une cadence comparable (par exemple toutes en 10 minutes), pour que les erreurs soient comparables.",
      "Pick games played under the same username and at a comparable time control (for example all at 10 minutes), so that the mistakes can be compared.",
    ),
    L("Importe-les dans Parties et analyse-les à la profondeur 16 ou plus.", "Import them into Games and analyse them at depth 16 or more."),
    L(
      "Parcours les deux ou trois erreurs les plus lourdes de chaque partie avant de choisir un thème de travail.",
      "Go through the two or three heaviest mistakes of each game before choosing a theme to work on.",
    ),
    L(
      `Reviens ensuite ici : le plan de quatre semaines n'est proposé qu'à partir de ${MIN_GAMES_FOR_DIAGNOSIS} parties analysées.`,
      `Then come back here: the four-week plan is only offered from ${MIN_GAMES_FOR_DIAGNOSIS} analysed games.`,
    ),
  ];

}

/**
 * Diagnosis of the player's main weaknesses from their analysed games.
 * - Fewer than `MIN_GAMES_FOR_DIAGNOSIS` games: « insufficient » status, provisional observations and data-collection protocol.
 * - Priorities are sorted: recurring first, then level (P0, P1, P3), then frequency per game.
 * - A weakness whose moves are more than 60 % already covered by a retained priority is not repeated.
 */
export function buildDiagnosis(samples: PlayerGameSample[], playerName: string): Diagnosis {
  const analyzedGames = samples.length;
  const allMoves = samples.flatMap((sample) => sample.moves);
  const metrics = samples.map(gameMetrics);
  const phases = phaseStats(samples);
  const accuracy = allMoves.length ? accuracyFromExpectedLosses(allMoves.map(({ move }) => moveExpectedLoss(move))) : null;

  const candidates = buildCandidates(samples, phases, accuracy).sort((first, second) => {
    const recurrence = Number(isRecurrent(second)) - Number(isRecurrent(first));
    return (
      recurrence ||
      WEAKNESS_META[first.id].tier - WEAKNESS_META[second.id].tier ||
      second.perGame - first.perGame ||
      second.moves.length - first.moves.length
    );
  });

  const selected: Candidate[] = [];
  const covered = new Set<string>();
  for (const candidate of candidates) {
    if (selected.length >= MAX_PRIORITIES) break;
    const novel = candidate.moves.filter(({ playerMove }) => !covered.has(positionKeyOf(playerMove.move))).length;
    if (selected.length > 0 && novel / candidate.moves.length < MIN_NOVEL_SHARE) continue;
    selected.push(candidate);
    for (const { playerMove } of candidate.moves) covered.add(positionKeyOf(playerMove.move));
  }
  const usedKeys = new Set<string>();
  const weaknesses = selected.map((candidate) => toWeakness(candidate, usedKeys, analyzedGames));

  const winning = samples.filter((sample) => sample.result !== "unknown");
  const reachedSamples = winning.filter((sample) =>
    sample.moves.some(({ move }) => moverExpectedBefore(move) >= WINNING_EXPECTED),
  );

  return {
    playerName: playerName.trim() || getDefaultPlayer(),
    status: analyzedGames === 0 ? "no-data" : analyzedGames < MIN_GAMES_FOR_DIAGNOSIS ? "insufficient" : "ok",
    analyzedGames,
    analyzedMoves: allMoves.length,
    accuracy,
    blundersPerGame: round1(average(metrics.map((item) => item.blunders))),
    mistakesPerGame: round1(average(metrics.map((item) => item.mistakes))),
    inaccuraciesPerGame: round1(average(metrics.map((item) => item.inaccuracies))),
    weaknesses,
    phases,
    conversion: {
      reached: reachedSamples.length,
      converted: reachedSamples.filter((sample) => sample.result === "win").length,
      unknownResult: analyzedGames - winning.length,
    },
    gamesWithoutBlunder: metrics.filter((item) => item.blunders === 0).length,
    strengths: computeStrengths(samples),
    trend: computeTrend(samples),
    protocol: analyzedGames >= MIN_GAMES_FOR_DIAGNOSIS ? [] : collectionProtocol(analyzedGames, playerName),
  };
}
