import { parsePgn, uciToSan } from "./pgn";
import { tr } from "../i18n";
import { BASE_EVALUATE_TIMEOUT_MS, EngineTimeoutError } from "./stockfish";
import { acquireEngine, type EngineLease } from "./enginePool";
import { detectTacticalMotifs } from "./tactical";
import { cacheEvaluations, getCachedEvaluation } from "./evaluationCache";
import { accuracyFromExpectedLosses, expectedScoreLoss } from "./accuracy";
import { evaluateMoveClassification } from "./exploration";
import { whitePovScore } from "./reviewFormat";
import { isTouchDevice } from "./analysisDepth";
import type {
  EngineEval,
  ReviewResult,
} from "./types";

/**
 * Cap on Stockfish engines launched in parallel (one single-threaded WASM worker each). Measured on 12 logical cores, 80 positions at depth 20:
 * 4 engines 51 s, 6 engines 36 s, 8 engines 33 s, 11 engines 29 s: beyond 6 the gain is small. A touch device keeps 4 (heat, battery, big.LITTLE cores).
 */
const maxParallelEngines = () => (isTouchDevice() ? 4 : 6);
/** At the end of the analysis, a position still in progress after this delay is also entrusted to the engines that have become free. */
const HEDGE_AFTER_MS = 20000;
const HEDGE_CHECK_MS = 1000;
/** Second pass, on the mistakes and blunders: a depth beyond the one chosen in the Settings. */
const DEEP_DEPTH = 24;
/** At most this many mistakes and blunders (the heaviest ones) are searched again, to bound the time. */
const MAX_DEEP_MOVES = 10;
/** Share of the progress bar given to the fast pass when a deeper pass follows: the bar never goes back. */
const FAST_PASS_SHARE = 0.8;
const PROGRESS_UNITS = 1000;
/** A “Missed” follows an opponent's mistake of at least 10 points of expected score. */
const MISS_OPPONENT_LOSS = 10;

function validateEvaluation(
  evaluation: EngineEval | undefined,
  index: number,
): EngineEval {
  if (
    !evaluation ||
    !Number.isFinite(evaluation.scoreCp) ||
    !Number.isFinite(evaluation.depth) ||
    evaluation.depth < 0 ||
    !Array.isArray(evaluation.pv)
  ) {
    throw new Error(
      `Évaluation Stockfish invalide pour la position ${index + 1}.`,
    );
  }

  return evaluation;
}

/**
 * A position that is too slow (loaded machine) must not make the whole game fail: a single new attempt with a tripled delay.
 * `fresh` searches: otherwise the score, hence the verdict, would vary with the engine and the order in which positions are distributed.
 */
async function evaluateWithRetry(engine: EngineLease, fen: string, depth: number, onRetry: () => void): Promise<EngineEval> {
  try {
    return await engine.evaluate(fen, depth, undefined, true);
  } catch (error) {
    if (!(error instanceof EngineTimeoutError)) throw error;
    onRetry();
    return engine.evaluate(fen, depth, BASE_EVALUATE_TIMEOUT_MS(depth) * 3, true);
  }
}

/** The positions at `indices` go through several single-threaded engines in parallel; each result lands in `results[i]`, `report` follows the progress. */
async function evaluatePositions(
  fens: readonly string[],
  indices: readonly number[],
  depth: number,
  results: Array<EngineEval | undefined>,
  report: (done: number, workerCount: number, slowPositions: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (indices.length === 0) return;
  // The positions are independent: several single-threaded engines analyse them in parallel.
  const workerCount = Math.min(indices.length, maxParallelEngines(), Math.max(1, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1));
  const engines = Array.from({ length: workerCount }, () => acquireEngine());
  let nextStep = 0;
  let done = 0;
  let slowPositions = 0;
  let settled = false;
  let finish!: () => void;
  let fail!: (error: unknown) => void;
  const finished = new Promise<void>((resolve, reject) => {
    finish = () => { settled = true; resolve(); };
    fail = (error) => { settled = true; reject(error); };
  });
  const onAbort = () => {
    engines.forEach((engine) => engine.stop());
    fail(new DOMException("Analyse interrompue par l’utilisateur.", "AbortError"));
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  // An engine that no longer responds must not block the end of the analysis: the free engines redo the straggling position.
  const startedAt = new Map<number, number>();
  const attempts = new Map<number, number>();
  const hedged = new Set<number>();
  // Written in one go at the end (even if interrupted): the cache fits in localStorage, whose write blocks the main thread.
  const computed: Array<[string, EngineEval]> = [];
  const evaluateOne = async (engine: EngineLease, i: number) => {
    if (!startedAt.has(i)) startedAt.set(i, Date.now());
    attempts.set(i, (attempts.get(i) ?? 0) + 1);
    try {
      const evaluation = validateEvaluation(await evaluateWithRetry(engine, fens[i], depth, () => { slowPositions += 1; }), i);
      if (settled || results[i]) return;
      results[i] = evaluation;
      computed.push([fens[i], evaluation]);
      done += 1;
      report(done, workerCount, slowPositions);
      if (done === indices.length) finish();
    } catch (error) {
      const left = (attempts.get(i) ?? 1) - 1;
      attempts.set(i, left);
      // A backup attempt that fails does not matter as long as the original attempt is still running.
      if (!results[i] && left === 0) fail(error);
    }
  };
  const run = async (engine: EngineLease) => {
    while (!settled) {
      if (nextStep < indices.length) {
        await evaluateOne(engine, indices[nextStep++]);
        continue;
      }
      const slow = indices.find((i) => !results[i] && !hedged.has(i) && Date.now() - (startedAt.get(i) ?? Date.now()) > HEDGE_AFTER_MS);
      if (slow !== undefined) {
        hedged.add(slow);
        await evaluateOne(engine, slow);
        continue;
      }
      await new Promise<void>((resolve) => { globalThis.setTimeout(resolve, HEDGE_CHECK_MS); });
    }
  };
  engines.forEach((engine) => { run(engine).catch(fail); });
  try {
    await finished;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    engines.forEach((engine) => engine.release());
    cacheEvaluations(computed);
  }
}

/** Mistakes and blunders decide the training: they are searched again deeper, the other moves keep the fast pass. */
async function deepenCriticalMoves(
  game: ReturnType<typeof parsePgn>,
  evaluations: EngineEval[],
  depth: number,
  ignoreCache: boolean,
  onProgress: (done: number, total: number, label: string, deep?: boolean) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (depth >= DEEP_DEPTH) return;
  const critical = game.moves
    .map((move, i) => ({ i, ...evaluateMoveClassification(validateEvaluation(evaluations[i], i), validateEvaluation(evaluations[i + 1], i + 1), move.uci, move.fenBefore) }))
    .filter(({ classification }) => classification === "mistake" || classification === "blunder")
    .sort((a, b) => b.cpLoss - a.cpLoss)
    .slice(0, MAX_DEEP_MOVES);
  const wanted = [...new Set(critical.flatMap(({ i }) => [i, i + 1]))].sort((a, b) => a - b);
  const refined: Array<EngineEval | undefined> = new Array(game.positions.length);
  const todo: number[] = [];
  for (const i of wanted) {
    const cached = ignoreCache ? undefined : getCachedEvaluation(game.positions[i], DEEP_DEPTH);
    if (cached) refined[i] = cached;
    else todo.push(i);
  }
  try {
    await evaluatePositions(game.positions, todo, DEEP_DEPTH, refined, (done) => {
      onProgress(FAST_PASS_SHARE * PROGRESS_UNITS + (done / todo.length) * (1 - FAST_PASS_SHARE) * PROGRESS_UNITS, PROGRESS_UNITS, tr("an.deepening"), true);
    }, signal);
  } catch (error) {
    // The fast pass is already a complete analysis: only the user's interruption stops it.
    if (error instanceof DOMException && error.name === "AbortError") throw error;
  }
  const verdictOf = (i: number) => {
    const move = game.moves[i];
    return evaluateMoveClassification(validateEvaluation(evaluations[i], i), validateEvaluation(evaluations[i + 1], i + 1), move.uci, move.fenBefore);
  };
  const before = critical.map(({ i }) => verdictOf(i));
  for (const i of wanted) {
    const evaluation = refined[i];
    if (evaluation) evaluations[i] = evaluation;
  }
  // Trace for the curious (browser console): what the deeper pass changed on each re-examined move.
  console.info(
    `[deep pass] depth ${depth} → ${DEEP_DEPTH}, ${critical.length} move(s) re-examined`,
    critical.map(({ i }, k) => {
      const after = verdictOf(i);
      const move = game.moves[i];
      const changed = before[k].classification !== after.classification || before[k].bestUci !== after.bestUci;
      return {
        move: `${move.moveNumber}${move.color === "w" ? "." : "..."} ${move.san}`,
        verdict: before[k].classification === after.classification ? after.classification : `${before[k].classification} → ${after.classification}`,
        cpLoss: `${Math.round(before[k].cpLoss)} → ${Math.round(after.cpLoss)}`,
        best: before[k].bestSan === after.bestSan ? after.bestSan : `${before[k].bestSan} → ${after.bestSan}`,
        changed,
      };
    }),
  );
}

export async function reviewPgn(
  pgn: string,
  depth: number,
  onProgress: (done: number, total: number, label: string, deep?: boolean) => void,
  signal?: AbortSignal,
  /** Reanalysis requested: all the positions go through the engine again, the cache is only completed. */
  ignoreCache = false,
): Promise<ReviewResult> {
  const game = parsePgn(pgn);

  if (game.positions.length !== game.moves.length + 1) {
    throw new Error(
      "La partie PGN contient un nombre incohérent de positions et de coups.",
    );
  }

  const evaluations: EngineEval[] = new Array(game.positions.length);
  const missing: number[] = [];
  for (let i = 0; i < game.positions.length; i++) {
    const cached = ignoreCache ? undefined : getCachedEvaluation(game.positions[i], depth);
    if (cached && cached.depth >= depth) evaluations[i] = cached;
    else missing.push(i);
  }

  const cachedCount = game.positions.length - missing.length;
  const assertNotAborted = () => {
    if (signal?.aborted) throw new DOMException("Analyse interrompue par l’utilisateur.", "AbortError");
  };
  assertNotAborted();
  await evaluatePositions(game.positions, missing, depth, evaluations, (done, workerCount, slowPositions) => {
    const share = depth >= DEEP_DEPTH ? 1 : FAST_PASS_SHARE;
    onProgress(
      ((cachedCount + done) / game.positions.length) * share * PROGRESS_UNITS,
      PROGRESS_UNITS,
      `${tr("an.positions", { cached: cachedCount, engines: tr(workerCount > 1 ? "an.engineMany" : "an.engineOne", { n: workerCount }) })}${slowPositions ? tr(slowPositions > 1 ? "an.slowMany" : "an.slowOne", { n: slowPositions }) : ""}`,
    );
  }, signal);
  assertNotAborted();
  await deepenCriticalMoves(game, evaluations, depth, ignoreCache, onProgress, signal);

  const moves = game.moves.map((move, i) => {
    const before = validateEvaluation(evaluations[i], i);
    const after = validateEvaluation(evaluations[i + 1], i + 1);

    /*
     * Stockfish evaluates from the point of view of the side to move.
     * After the move, the point of view is the opponent's.
     */
    const evalAfterForMover = -after.scoreCp;
    // Same classification as on the exploration board (for mates, the loss in centipawns is a heuristic).
    const { classification, cpLoss, bestUci, bestSan } = evaluateMoveClassification(before, after, move.uci, move.fenBefore);
    const tacticalMotifs = detectTacticalMotifs(move, before);
    // Missed: the opportunity offered by an opponent's mistake (or a mate in 1) is let go without committing a blunder.
    const opponentLoss = i > 0 ? expectedScoreLoss(evaluations[i - 1], evaluations[i]) : 0;
    const missed =
      (classification === "inaccuracy" || classification === "mistake") &&
      (opponentLoss >= MISS_OPPONENT_LOSS || tacticalMotifs.some((motif) => motif.type === "missed-mate"));
    const refutationUci =
      (classification === "mistake" || classification === "blunder") && after.pv[0] ? after.pv[0] : undefined;
    let refutationSan: string | undefined;
    if (refutationUci) {
      try {
        refutationSan = uciToSan(move.fenAfter, refutationUci);
      } catch {
        refutationSan = undefined;
      }
    }

    return {
      ply: i + 1,
      moveNumber: move.moveNumber,
      color: move.color,
      san: move.san,
      uci: move.uci,
      fenBefore: move.fenBefore,
      fenAfter: move.fenAfter,
      evalBefore: before.scoreCp,
      evalBeforeMate: before.mate,
      evalAfterForMover,
      evalAfterMate: after.mate,
      cpLoss,
      classification,
      bestUci,
      bestSan,
      refutationUci: refutationSan ? refutationUci : undefined,
      refutationSan,
      ...(refutationSan ? { refutationPv: after.pv.slice(0, 8) } : {}),
      pv: before.pv,
      tacticalMotifs,
      ...(missed ? { missed } : {}),
    };
  });

  const whiteLosses = moves
    .filter((move) => move.color === "w")
    .map((move) => expectedScoreLoss(evaluations[move.ply - 1], evaluations[move.ply]));

  const blackLosses = moves
    .filter((move) => move.color === "b")
    .map((move) => expectedScoreLoss(evaluations[move.ply - 1], evaluations[move.ply]));

  // Conversion of the evaluations to White's point of view.
  // The side to move comes from each position's FEN, not from the index's parity:
  // with a starting FEN where Black moves first, the parity would invert the whole curve.
  const evaluationsWhitePov = evaluations.map((evaluation, i) => whitePovScore(evaluation.scoreCp, game.positions[i]));

  onProgress(
    PROGRESS_UNITS,
    PROGRESS_UNITS,
    missing.length === 0 ? tr("an.doneCached") : tr("an.done"),
  );

  return {
    game,
    moves,
    whiteAccuracy: accuracyFromExpectedLosses(whiteLosses),
    blackAccuracy: accuracyFromExpectedLosses(blackLosses),
    depth,
    evaluationsWhitePov,
  };
}
