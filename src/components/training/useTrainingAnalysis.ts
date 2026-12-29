import { useEffect, useMemo, useRef, useState } from "react";
import type { ReviewResult } from "../../lib/types";
import { assessLevel } from "../../lib/adaptive";
import type { loadAdaptive } from "../../lib/adaptiveStore";
import { buildRepertoire, repertoireGames } from "../../lib/repertoire";
import { computeEndgameStats, costliestEndgame } from "../../lib/endgameStats";
import { exerciseThemes, isFault, motifStats, punishThemes } from "../../lib/tacticThemes";
import { flawLabel, flawStats, warmFlawKind } from "../../lib/recurringFlaw";
import { matchOpening, withRecognizedOpenings, type OpeningTable } from "../../lib/openings";
import { buildDiagnosis, collectPlayerSamples, playersByGames, computeAccuracyTrend, computeOpeningStats, costliestOpening, costliestTheoryExit, matchesWeakness, openingCostLine, theoryExitLine, weaknessIdsOf, type WeaknessId } from "../../lib/diagnostic";
import { inputPending } from "../../lib/inputPending";
import { loadAnalyses } from "../../lib/analysisStore";
import { restoreMoveFacts, saveMoveFacts } from "../../lib/moveFacts";
import { useI18n } from "../../hooks/useI18n";
import { phasesForMoves, type GamePhase } from "../../lib/phases";
import { buildAnalysisItems, buildLatestItems, dueItems, positionKey, withinMateLength, type PracticeStats, type TrainingData } from "../../lib/trainingQueue";
import { NO_DATA } from "./trainingRefresh";

/**
 * The first calculation (several MB of analyses) is split into steps of one task each: between two steps the browser
 * breathes, so the loader keeps spinning instead of freezing during the whole mount (Android WebView).
 * Each memo works only on empty data until its step is reached.
 */
export const LAST_STAGE = 13;
const NO_SAMPLES: never[] = [];
/** A first calculation interrupted (app closed) resumes from its last save. */
const SAVE_EVERY_MS = 10_000;
const NO_KEYS = new Set<string>();

/**
 * Everything the Training Center deduces from the analyses (player samples, statistics, exercise queue, themes).
 * `stage` paces the calculations: each memo works only on empty data until its step is reached.
 */
export function useTrainingAnalysis({ trainingData, stage, followedPlayer, stats, adaptive, openingTable, mateLimit }: {
  trainingData: TrainingData;
  stage: number;
  followedPlayer: string;
  stats: PracticeStats;
  adaptive: ReturnType<typeof loadAdaptive>;
  openingTable: OpeningTable | null;
  /** Longest mate the sessions may ask. */
  mateLimit: number;
}) {
  // Many results carry labels or sentences in the active language: they are recomputed when it changes.
  const { language } = useI18n();
  const ready = (step: number) => stage >= step;
  // The followed player is the Settings username (empty = automatic); the old local selector is removed.
  const trainingPlayer = "";
  const phasesCacheRef = useRef(new WeakMap<ReviewResult, GamePhase[]>());
  const availablePlayers = useMemo(() => playersByGames(trainingData.analyses, trainingData.games), [trainingData]);
  const diagnosticSamples = useMemo(
    () => collectPlayerSamples(trainingData.analyses, trainingData.games, trainingPlayer),
    [trainingData, trainingPlayer, followedPlayer],
  );
  const r1 = ready(1), r2 = ready(2), r3 = ready(3), r4 = ready(4), r5 = ready(5), r6 = ready(6), r8 = ready(8), r10 = ready(10), r11 = ready(11), r12 = ready(12), r13 = ready(13);
  const accuracyTrend = useMemo(() => computeAccuracyTrend(r2 ? diagnosticSamples : NO_SAMPLES), [r2, diagnosticSamples]);

  // The tactical motifs (chess.js on each mistake) weigh several seconds and are only used by the collapsed “Erreurs et thèmes” panel:
  // they are computed after display, in small batches that yield control, then the panel appears.
  const [motifsReady, setMotifsReady] = useState(false);
  const [errorsReady, setErrorsReady] = useState(false);
  // Progress (in %, by steps of 5 to limit renders) of the first phase, the one the “Mes erreurs” tab waits for.
  const [themesProgress, setThemesProgress] = useState(0);
  const motifs = useMemo(() => motifStats(r3 && motifsReady ? diagnosticSamples.flatMap((sample) => sample.moves.map(({ move }) => move)) : []), [r3, motifsReady, diagnosticSamples, language]);
  const openingSamples = useMemo(
    () => (!r4 ? NO_SAMPLES : openingTable ? withRecognizedOpenings(diagnosticSamples, openingTable) : diagnosticSamples),
    [r4, diagnosticSamples, openingTable],
  );
  const openingStats = useMemo(() => computeOpeningStats(openingSamples), [openingSamples]);
  // The opening that costs the most pawns on average, and the mistakes of your first 10 moves in its games.
  const costlyOpening = useMemo(() => costliestOpening(openingStats), [openingStats]);
  const openingCost = useMemo(() => (costlyOpening ? openingCostLine(costlyOpening) : null), [costlyOpening, language]);
  const endgameStats = useMemo(() => computeEndgameStats(r4 ? diagnosticSamples : NO_SAMPLES), [r4, diagnosticSamples, language]);
  const costlyEndgame = useMemo(() => costliestEndgame(endgameStats), [endgameStats]);
  // The repertoire: your recurring opening moves, drawn from the analysed games.
  const repertoireLines = useMemo(() => {
    if (!r5) return [];
    const games = repertoireGames(trainingData.analyses, diagnosticSamples);
    return [...buildRepertoire(games, "w", openingTable), ...buildRepertoire(games, "b", openingTable)];
  }, [r5, trainingData, diagnosticSamples, openingTable, language]);
  const theoryExitStat = useMemo(() => (r5 && openingTable ? costliestTheoryExit(openingSamples, openingTable) : null), [r5, openingSamples, openingTable]);
  const theoryExit = useMemo(() => (theoryExitStat ? theoryExitLine(theoryExitStat) : null), [theoryExitStat, language]);
  const openingKeys = useMemo(() => {
    if (!r5 || !costlyOpening) return NO_KEYS;
    const games = openingSamples.filter((sample) => sample.opening === costlyOpening.opening && sample.color === costlyOpening.color);
    return new Set(games.flatMap((sample) => sample.moves.filter((playerMove) => matchesWeakness("opening", playerMove)).map(({ move }) => positionKey(move))));
  }, [r5, openingSamples, costlyOpening]);
  // Themes and flaws of the games already worked out in an earlier launch: read before the calculations below, which then skip them.
  const [factsFor, setFactsFor] = useState<TrainingData | null>(null);
  useEffect(() => {
    if (!r1) return;
    let cancelled = false;
    void restoreMoveFacts(trainingData.analyses).then(() => { if (!cancelled) setFactsFor(trainingData); });
    return () => { cancelled = true; };
  }, [r1, trainingData]);
  const factsRead = factsFor === trainingData;
  // Position flaws are expensive (each move is replayed; ~2 s per third of a 500-game library on a slow phone): they are computed ahead
  // of time in 25 ms batches that yield control, then `flaws` only reads the cache. `flawsFor` names the samples already warmed.
  const [flawsFor, setFlawsFor] = useState<typeof diagnosticSamples | null>(null);
  useEffect(() => {
    if (!r6 || !factsRead || flawsFor === diagnosticSamples) return;
    const moves = diagnosticSamples.flatMap((sample) => sample.moves.filter(({ move }) => move.color === sample.color).map(({ move }) => move));
    let index = 0;
    let timer = 0;
    const run = () => {
      if (inputPending()) { timer = window.setTimeout(run, 100); return; }
      const until = performance.now() + 25;
      while (index < moves.length && performance.now() < until) warmFlawKind(moves[index++]);
      saveMoveFacts(loadAnalyses, SAVE_EVERY_MS);
      if (index < moves.length) timer = window.setTimeout(run, 4);
      else setFlawsFor(diagnosticSamples);
    };
    timer = window.setTimeout(run, 0);
    return () => window.clearTimeout(timer);
  }, [r6, factsRead, flawsFor, diagnosticSamples]);
  const flaws = useMemo(() => flawStats(r8 && flawsFor === diagnosticSamples ? diagnosticSamples : NO_SAMPLES), [r8, flawsFor, diagnosticSamples, language]);
  const diagnosis = useMemo(() => buildDiagnosis(r10 ? diagnosticSamples : NO_SAMPLES, trainingPlayer), [r10, diagnosticSamples, trainingPlayer, followedPlayer, language]);
  const analysisItems = useMemo(() => buildAnalysisItems(r11 ? trainingData : NO_DATA, trainingPlayer), [r11, trainingData, trainingPlayer, followedPlayer]);
  const latestItems = useMemo(() => buildLatestItems(r12 ? analysisItems : [], stats, adaptive), [r12, analysisItems, stats, adaptive]);
  // What the sessions draw from: the longer mates wait for their medal, but stay in the lists by theme.
  const offeredItems = useMemo(() => latestItems.filter((item) => withinMateLength(item, mateLimit)), [latestItems, mateLimit]);
  useEffect(() => {
    if (stage < LAST_STAGE || !factsRead || motifsReady) return;
    const heads = latestItems.flatMap((item) => (item.move ? [item.move] : []));
    const moves = diagnosticSamples.flatMap((sample) => sample.moves.map(({ move }) => move)).filter(isFault);
    // First the positions of the “Mes erreurs” tab (which waits for this calculation), then the offered motifs of the collapsed panel.
    const queue = [...heads.map((move) => [move, false] as const), ...moves.map((move) => [move, true] as const)];
    let index = 0;
    let timer = 0;
    const run = () => {
      if (inputPending()) { timer = window.setTimeout(run, 100); return; }
      const until = performance.now() + 25;
      while (index < queue.length && performance.now() < until) {
        const [move, withPunish] = queue[index++];
        exerciseThemes(move);
        if (withPunish) punishThemes(move);
      }
      saveMoveFacts(loadAnalyses, SAVE_EVERY_MS);
      if (index >= heads.length) setErrorsReady(true);
      else setThemesProgress(Math.floor((index * 20) / heads.length) * 5);
      if (index < queue.length) timer = window.setTimeout(run, index < heads.length ? 4 : 20);
      else setMotifsReady(true);
    };
    timer = window.setTimeout(run, 0);
    return () => window.clearTimeout(timer);
  }, [stage, factsRead, motifsReady, diagnosticSamples, latestItems]);
  // Everything is worked out, or the games changed and the calculations above did the new ones.
  useEffect(() => { if (motifsReady && factsRead) saveMoveFacts(loadAnalyses); }, [motifsReady, factsRead, flawsFor, trainingData, latestItems]);
  // While the themes are being worked out, the positions already done (their themes are cached) can be shown: the progress is a
  // floor, so the first `floor(heads × progress %)` positions of the queue are certainly computed.
  const themeItems = useMemo(() => {
    if (errorsReady) return latestItems;
    const heads = latestItems.filter((item) => item.move).length;
    let left = Math.floor((heads * themesProgress) / 100);
    const done: typeof latestItems = [];
    for (const item of latestItems) {
      if (left <= 0) break;
      done.push(item);
      if (item.move) left--;
    }
    return done;
  }, [errorsReady, latestItems, themesProgress]);
  const openingItems = useMemo(() => offeredItems.filter((item) => item.move && openingKeys.has(positionKey(item.move))), [offeredItems, openingKeys]);
  // Your endgame mistakes of the type that costs the most pawns, playable in a session.
  const endgameItems = useMemo(() => {
    const keys = new Set(costlyEndgame?.keys);
    return offeredItems.filter((item) => item.move && keys.has(positionKey(item.move)));
  }, [offeredItems, costlyEndgame]);
  // The exercises whose move is a faulty exit from the theory of the opening designated by the Diagnosis.
  const theoryExitItems = useMemo(() => {
    const keys = new Set(theoryExitStat?.keys);
    return offeredItems.filter((item) => item.move && keys.has(positionKey(item.move)));
  }, [offeredItems, theoryExitStat]);
  // Among them, the moves that left theory: the opening session starts there.
  const exitKeys = useMemo(() => {
    const keys = new Set<string>();
    if (!r13 || !openingTable) return keys;
    for (const item of openingItems) {
      if (!item.move || !item.sourceReview) continue;
      const book = matchOpening(item.sourceReview.moves.map((reviewMove) => reviewMove.fenAfter), openingTable);
      if (book && item.move.ply === book.lastTheoryPly + 1) keys.add(positionKey(item.move));
    }
    return keys;
  }, [r13, openingItems, openingTable]);
  // Themes that have exercises in the Themes tab: the only ones Progress can send to.
  const trainableThemes = useMemo(() => new Set(r13 && motifsReady ? latestItems.flatMap((item) => (item.move ? exerciseThemes(item.move) : [])) : []), [r13, motifsReady, latestItems]);
  const levelAssessment = useMemo(() => assessLevel(adaptive.log), [adaptive]);

  // Diagnosis themes (weaknesses) of each position worked on, .
  const themesByKey = useMemo(() => {
    const map = new Map<string, WeaknessId[]>();
    if (!r13) return map;
    for (const item of latestItems) {
      if (!item.move || !item.sourceReview) continue;
      let phases = phasesCacheRef.current.get(item.sourceReview);
      if (!phases) {
        phases = phasesForMoves(item.sourceReview.moves);
        phasesCacheRef.current.set(item.sourceReview, phases);
      }
      const phase = phases[item.move.ply - 1];
      if (phase) map.set(positionKey(item.move), weaknessIdsOf({ move: item.move, phase }));
    }
    return map;
  }, [r13, latestItems]);
  const due = useMemo(() => dueItems(offeredItems, Date.now()), [offeredItems]);
  // Computed on the analyses, not on the queue: the queue changes at every attempt and this calculation goes through all the positions.
  const flawKeys = useMemo(() => {
    const worst = flaws[0]?.label;
    // Nothing to compare with before the flaws are ready: do not replay every move for nothing.
    if (!worst) return NO_KEYS;
    return new Set(analysisItems.flatMap((item) => (item.move && flawLabel(item.move) === worst ? [positionKey(item.move)] : [])));
  }, [analysisItems, flaws]);
  return { availablePlayers, diagnosticSamples, accuracyTrend, motifsReady, errorsReady, themesProgress, themeItems, motifs, openingStats, costlyOpening, openingCost, endgameStats, costlyEndgame, repertoireLines, theoryExitStat, theoryExit, flaws, diagnosis, latestItems, offeredItems, openingItems, endgameItems, theoryExitItems, exitKeys, trainableThemes, levelAssessment, themesByKey, due, flawKeys };
}
