import { L } from './hints/core';

import { mateToComparableScore } from './engineScore';
import { isTouchDevice } from './analysisDepth';
import { markThreadsUnavailable } from './engineThreads';
import type { EngineEval } from './types';

/** Timeout exceeded during a computation: the caller can retry with a longer timeout (slow machine). */
export class EngineTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineTimeoutError';
  }
}

/** The worker crashed (its raw message, often “Uncaught [object Object]”, says nothing useful): the engine restarts at the next computation. */
export class EngineCrashError extends Error {
  constructor(readonly detail: string) {
    super(L('Le moteur d’analyse s’est arrêté de façon inattendue.', 'The analysis engine stopped unexpectedly.'));
    this.name = 'EngineCrashError';
  }
}

/** Beyond this, an abandoned computation will no longer stop: the worker is restarted. */
const STOP_TIMEOUT_MS = 5000;

/** Computation abandoned by `cancel()` or `terminate()` (position change, view closed). */
export class EngineCancelledError extends Error {
  constructor() {
    super('Analyse Stockfish interrompue.');
    this.name = 'EngineCancelledError';
  }
}

export const BASE_EVALUATE_TIMEOUT_MS = (depth: number) => Math.max(30000, depth * 5000);

/*
 * Screen locked or tab in the background: the browser freezes the page and the engine. On return, a computation's timeout
 * would already have elapsed although the engine could not work; the timeout therefore counts only the time the page is visible.
 */
const pageHidden = () => typeof document !== 'undefined' && document.hidden;

const TICK_MS = 1000;
/** Returns to the foreground that grant a full timeout again; beyond this, only visible time counts (otherwise a dead engine would never expire). */
const MAX_DEADLINE_RESETS = 2;

/**
 * The timeout counts only the time the page is visible. On return from a locked screen it restarts in full
 * (the frozen engine needs time to resume), but only twice: a phone that is left and picked up
 * again and again must not let a crashed engine wait indefinitely.
 */
function visibleTimeout(holder: { timeoutId: number }, onExpire: () => void, ms: number): void {
  let visible = 0;
  let resets = 0;
  let away = pageHidden();
  let last = Date.now();
  const tick = () => {
    const now = Date.now();
    const gap = now - last;
    last = now;
    // A timer late by several seconds signals a frozen page: that time does not count.
    if (pageHidden() || gap > TICK_MS * 3) away = true;
    else {
      if (away) {
        away = false;
        if (resets < MAX_DEADLINE_RESETS) { resets++; visible = 0; }
      }
      visible += gap;
    }
    if (visible >= ms) onExpire();
    else holder.timeoutId = window.setTimeout(tick, Math.min(TICK_MS, ms - visible));
  };
  holder.timeoutId = window.setTimeout(tick, Math.min(TICK_MS, ms));
}

type MultiPending = {
  resolve: (value: EngineEval[]) => void;
  reject: (reason?: unknown) => void;
  lastByPv: Map<number, EngineEval>;
  timeoutId: number;
  /** Requested depth, and what to tell the caller when a shallower depth is complete (all the lines at the same depth). */
  depth: number;
  onProgress?: (lines: EngineEval[]) => void;
  notifiedDepth: number;
  notifiedAt: number;
};

/** Below this depth the lines are too unstable to show; then one report every two depths, so the arrows do not flicker. */
export const PROGRESS_FROM_DEPTH = 12;
const PROGRESS_STEP = 2;
/** The first depths come within a few ms of each other: a report closer than this to the previous one is skipped (the next depth takes over). */
export const PROGRESS_MIN_GAP_MS = 400;

/** Transposition table of a deep multi-line search (the 16 MB default fills up at depth 25). Only the engine serving the arrows grows: the Review's parallel engines keep the default. */
export const multiPvHashMb = () => (isTouchDevice() ? 32 : 64);

/** The depth a progress report is due for: every line at one depth, deep enough, past the last report, short of the final result. */
export function progressDepth(lines: EngineEval[], requested: number, notified: number): number | null {
  if (!lines.length) return null;
  const depth = lines[0].depth;
  if (lines.some((line) => line.depth !== depth)) return null;
  if (depth < PROGRESS_FROM_DEPTH || depth >= requested || depth < notified + PROGRESS_STEP) return null;
  return depth;
}

type Pending = {
  resolve: (value: EngineEval) => void;
  reject: (reason?: unknown) => void;
  last: EngineEval | null;
  timeoutId: number;
};

export class StockfishEngine {
  private worker!: Worker;
  private pending: Pending | null = null;
  private multiPending: MultiPending | null = null;
  /** Hash size the worker currently has (UCI default 16): a restarted worker goes back to it. */
  private hashMb = 16;
  private readyPromise!: Promise<void>;
  /** The worker crashed: it is recreated at the next computation. */
  private broken = false;
  /** Computations interrupted by timeout whose `bestmove` has not yet arrived: to be ignored. */
  private staleSearches = 0;
  /** Wakes the computation waiting for the previous one to stop completely. */
  private onStopped: (() => void) | null = null;
  /** Queue: concurrent calls run one after another. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Position of the last variations search, when nothing else has run on this worker since: its transposition table is then still the one of that search. */
  private lastMultiFen: string | null = null;
  /** Incremented by `cancel()`: computations queued before the cancellation are abandoned. */
  private generation = 0;

  /** `threads` > 1: the multi-thread build (own folder, its `.wasm` has the same name), for the engine that draws the arrows. */
  constructor(private threads = 1) {
    this.readyPromise = this.start();
  }

  get threadCount(): number {
    return this.threads;
  }

  private start(): Promise<void> {
    this.broken = false;
    this.hashMb = 16;
    this.lastMultiFen = null;
    this.staleSearches = 0;
    this.worker = new Worker(`${import.meta.env.BASE_URL}engine/${this.threads > 1 ? 'mt/' : ''}stockfish.js`);

    this.worker.onmessage = (event: MessageEvent) => {
      this.handleLine(String(event.data).trim());
    };

    this.worker.onerror = (event: ErrorEvent) => {
      // A threaded build that cannot run here is not retried: the engine restarts as a single-thread one.
      if (this.threads > 1) { markThreadsUnavailable(); this.threads = 1; }
      this.broken = true;
      this.onStopped?.();
      this.rejectPending(new EngineCrashError(event.message ?? ''));
    };

    // A single reset per worker: keeping the transposition table speeds up chained searches. The Review empties it itself (`fresh`).
    const threads = this.threads;
    return this.waitReady().then(() => {
      if (threads > 1) this.worker.postMessage(`setoption name Threads value ${threads}`);
      this.worker.postMessage('ucinewgame');
    });
  }

  /** Restarts the worker if it crashed, so that a one-off failure does not make the engine unusable. */
  private restartIfBroken(): void {
    if (!this.broken) return;
    this.worker.terminate();
    this.readyPromise = this.start();
  }

  private waitReady(): Promise<void> {
    return new Promise((resolve, reject) => {
      let uciInitialized = false;

      const timeout = window.setTimeout(() => {
        this.worker.removeEventListener('message', listener);
        reject(new Error(L('Délai dépassé pendant l’initialisation de Stockfish.', 'Stockfish took too long to initialise.')));
      }, 15000);

      const listener = (event: MessageEvent) => {
        const line = String(event.data).trim();

        if (line === 'uciok' && !uciInitialized) {
          uciInitialized = true;
          this.worker.postMessage('isready');
          return;
        }

        if (line === 'readyok') {
          window.clearTimeout(timeout);
          this.worker.removeEventListener('message', listener);
          resolve();
        }
      };

      // A worker that does not start (file not found, WASM refused) fails right away with its real cause.
      const onError = (event: ErrorEvent) => {
        window.clearTimeout(timeout);
        this.worker.removeEventListener('message', listener);
        reject(new Error(event.message ? L(`Stockfish n’a pas démarré : ${event.message}`, `Stockfish failed to start: ${event.message}`) : L('Stockfish n’a pas démarré.', 'Stockfish failed to start.')));
      };
      this.worker.addEventListener('error', onError, { once: true });

      this.worker.addEventListener('message', listener);
      this.worker.postMessage('uci');
    });
  }

  private enqueue<T>(task: (generation: number) => Promise<T>): Promise<T> {
    const generation = this.generation;
    const guarded = () => (generation === this.generation ? task(generation) : Promise.reject(new EngineCancelledError()));
    const run = this.queue.then(guarded, guarded);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private handleLine(line: string): void {
    // Output of an already abandoned computation: must not contaminate the next computation.
    if (this.staleSearches > 0) {
      if (line.startsWith('bestmove ') && --this.staleSearches === 0) {
        this.worker.postMessage('setoption name MultiPV value 1');
        this.onStopped?.();
      }
      return;
    }

    const multiPending = this.multiPending;
    const pending = this.pending;
    if (!pending && !multiPending) return;

    if (line.startsWith('info ')) {
      // Scores with a bound are not exact evaluations.
      if (/\b(?:lowerbound|upperbound)\b/.test(line)) {
        return;
      }

      const hasScore = /\bscore (?:cp -?\d+|mate -?\d+)/.test(line);

      if (!hasScore) return;

      const depthMatch = line.match(/\bdepth (\d+)/);
      const cpMatch = line.match(/\bscore cp (-?\d+)/);
      const mateMatch = line.match(/\bscore mate (-?\d+)/);
      const pvMatch = line.match(/\bpv (.+)$/);

      const mate = mateMatch ? Number(mateMatch[1]) : null;

      const scoreCp = cpMatch
        ? Number(cpMatch[1])
        : mate !== null
          ? mateToComparableScore(mate)
          : null;

      if (scoreCp === null || !Number.isFinite(scoreCp)) return;

      const pvIndex = Number(line.match(/\bmultipv (\d+)/)?.[1] ?? '1');
      const previous = multiPending?.lastByPv.get(pvIndex) ?? pending?.last ?? null;
      const evaluation: EngineEval = {
        scoreCp, mate,
        depth: depthMatch ? Number(depthMatch[1]) : previous?.depth ?? 0,
        pv: pvMatch ? pvMatch[1].trim().split(/\s+/) : previous?.pv ?? [],
      };
      if (multiPending) {
        multiPending.lastByPv.set(pvIndex, evaluation);
        if (multiPending.onProgress) {
          const lines = [...multiPending.lastByPv.entries()].sort((a, b) => a[0] - b[0]).map(([, value]) => value);
          const depth = progressDepth(lines, multiPending.depth, multiPending.notifiedDepth);
          const now = Date.now();
          if (depth !== null && now - multiPending.notifiedAt >= PROGRESS_MIN_GAP_MS) {
            multiPending.notifiedDepth = depth;
            multiPending.notifiedAt = now;
            multiPending.onProgress(lines);
          }
        }
      } else if (pending) pending.last = evaluation;
      return;
    }

    if (line.startsWith('bestmove ')) {
      if (multiPending) {
        window.clearTimeout(multiPending.timeoutId);
        this.multiPending = null;
        const candidates = [...multiPending.lastByPv.entries()].sort((a, b) => a[0] - b[0]).map(([, value]) => value);
        if (!candidates.length) multiPending.reject(new Error(L('Stockfish a terminé sans variante exploitable.', 'Stockfish finished without a usable line.')));
        else multiPending.resolve(candidates);
        this.worker.postMessage('setoption name MultiPV value 1');
        return;
      }
      if (!pending) return;
      window.clearTimeout(pending.timeoutId);
      this.pending = null;
      if (!pending.last) { pending.reject(new Error(L('Stockfish a terminé sans fournir de score exploitable.', 'Stockfish finished without giving a usable score.'))); return; }
      pending.resolve(pending.last);
    }
  }

  /** `fresh` empties the transposition table: the score then no longer depends on what this engine computed before. */
  evaluate(fen: string, depth: number, timeoutMs?: number, fresh = false): Promise<EngineEval> {
    return this.enqueue((generation) => this.evaluateNow(fen, depth, generation, timeoutMs, fresh));
  }

  /** `budgetMs`: after this time, the search stops and returns what the last completed depth gave. */
  evaluateMultiPV(fen: string, depth: number, count = 3, budgetMs?: number, onProgress?: (lines: EngineEval[]) => void): Promise<EngineEval[]> {
    return this.enqueue((generation) => this.evaluateMultiPVNow(fen, depth, count, generation, budgetMs, onProgress));
  }

  /** A computation cancelled while the worker is starting sends nothing. */
  private async ready(generation: number): Promise<void> {
    await this.stopped();
    this.restartIfBroken();
    await this.readyPromise;
    if (generation !== this.generation) throw new EngineCancelledError();
  }

  /** Stockfish crashes if a computation arrives while the previous one is still stopping: we wait for its `bestmove`. */
  private stopped(): Promise<void> {
    if (!this.staleSearches || this.broken) return Promise.resolve();
    return new Promise((resolve) => {
      const timeoutId = window.setTimeout(() => {
        this.broken = true;
        done();
      }, STOP_TIMEOUT_MS);
      const done = () => {
        window.clearTimeout(timeoutId);
        this.onStopped = null;
        resolve();
      };
      this.onStopped = done;
    });
  }

  private async evaluateNow(fen: string, depth: number, generation: number, timeoutMs?: number, fresh = false): Promise<EngineEval> {
    await this.ready(generation);

    if (this.pending) {
      throw new Error(L('Le moteur Stockfish est déjà occupé.', 'The Stockfish engine is already busy.'));
    }

    if (!Number.isInteger(depth) || depth < 1) {
      throw new Error(L('La profondeur d’analyse doit être un entier positif.', 'The analysis depth must be a positive integer.'));
    }

    return new Promise<EngineEval>((resolve, reject) => {
      const timeoutDuration = timeoutMs ?? BASE_EVALUATE_TIMEOUT_MS(depth);

      const pending: Pending = {
        resolve,
        reject,
        last: null,
        timeoutId: 0,
      };

      visibleTimeout(pending, () => {
        if (this.pending !== pending) return;

        this.pending = null;
        this.staleSearches++;
        this.worker.postMessage('stop');

        reject(
          new EngineTimeoutError(
            L(`Stockfish n’a pas terminé l’analyse dans le délai imparti (${depth} plies).`, `Stockfish did not finish the analysis in time (${depth} plies).`),
          ),
        );
      }, timeoutDuration);

      this.pending = pending;

      try {
        this.lastMultiFen = null;
        if (fresh) this.worker.postMessage('ucinewgame');
        this.worker.postMessage(`position fen ${fen}`);
        this.worker.postMessage(`go depth ${depth}`);
      } catch (error) {
        window.clearTimeout(pending.timeoutId);

        if (this.pending === pending) {
          this.pending = null;
        }

        reject(error);
      }
    });
  }


  private async evaluateMultiPVNow(fen: string, depth: number, count: number, generation: number, budgetMs?: number, onProgress?: (lines: EngineEval[]) => void): Promise<EngineEval[]> {
    await this.ready(generation);
    if (this.pending || this.multiPending) throw new Error(L('Le moteur Stockfish est déjà occupé.', 'The Stockfish engine is already busy.'));
    if (!Number.isInteger(depth) || depth < 1) throw new Error(L('La profondeur doit être un entier positif.', 'The depth must be a positive integer.'));
    const multipv = Math.max(1, Math.min(5, Math.floor(count)));
    return new Promise<EngineEval[]>((resolve, reject) => {
      let budgetId = 0;
      const pending: MultiPending = {
        resolve: (value) => { window.clearTimeout(budgetId); resolve(value); },
        reject: (reason) => { window.clearTimeout(budgetId); reject(reason); },
        lastByPv: new Map(),
        timeoutId: 0,
        depth,
        onProgress,
        notifiedDepth: 0,
        notifiedAt: 0,
      };
      // The `stop` is not an abandonment: the engine returns the lines of the last completed depth.
      if (budgetMs) budgetId = window.setTimeout(() => { if (this.multiPending === pending) this.worker.postMessage('stop'); }, budgetMs);
      visibleTimeout(pending, () => {
        if (this.multiPending !== pending) return;
        this.multiPending = null;
        this.staleSearches++;
        this.worker.postMessage('stop');
        reject(new Error(L(`Stockfish n’a pas terminé les variantes à la profondeur ${depth}.`, `Stockfish did not finish the lines at depth ${depth}.`)));
      }, Math.max(30000, depth * 6000));
      this.multiPending = pending;
      try {
        const hash = multiPvHashMb();
        if (this.hashMb !== hash) { this.hashMb = hash; this.worker.postMessage(`setoption name Hash value ${hash}`); }
        this.worker.postMessage(`setoption name MultiPV value ${multipv}`);
        this.worker.postMessage('isready');
        // Deepening the position just searched (depth 25, then 30) keeps its transposition table, so the depths already done are replayed quickly instead of starting again.
        // Any other position starts from an empty table: a search then gives the same lines whatever ran before it (a warm table changes the scores by a few centipawns and can swap two near-equal moves).
        // UCI accepts position/go after isready; the engine serialises the commands.
        if (this.lastMultiFen !== fen) this.worker.postMessage('ucinewgame');
        this.lastMultiFen = fen;
        this.worker.postMessage(`position fen ${fen}`);
        this.worker.postMessage(`go depth ${depth}`);
      } catch (error) {
        window.clearTimeout(pending.timeoutId);
        this.multiPending = null;
        reject(error);
      }
    });
  }

  stop(): void {
    this.worker.postMessage('stop');
  }

  /** Abandons the computation in progress and those in the queue; the worker stays ready for the next computation. */
  cancel(): void {
    this.generation++;
    if (this.pending || this.multiPending) {
      this.staleSearches++;
      this.worker.postMessage('stop');
    }
    this.rejectPending(new EngineCancelledError());
  }

  terminate(): void {
    this.generation++;
    this.onStopped?.();
    this.rejectPending(new EngineCancelledError());
    this.worker.terminate();
  }

  private rejectPending(error: Error): void {
    const { pending, multiPending } = this;
    this.pending = null;
    this.multiPending = null;
    if (pending) {
      window.clearTimeout(pending.timeoutId);
      pending.reject(error);
    }
    if (multiPending) {
      window.clearTimeout(multiPending.timeoutId);
      multiPending.reject(error);
    }
  }
}
