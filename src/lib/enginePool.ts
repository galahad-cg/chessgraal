import { trackEngineWork } from "./engineActivity";
import { arrowThreads } from "./engineThreads";
import { StockfishEngine } from "./stockfish";
import type { EngineEval } from "./types";

/** Engines kept ready between two computations: starting a worker (WASM + UCI) costs far more than a short search. */
const MAX_IDLE = 2;
/** A threaded engine holds several workers: one is kept. */
const MAX_IDLE_THREADED = 1;
/** An engine left idle for longer is stopped: each worker keeps its WASM and its table in memory. */
const IDLE_TTL_MS = 60_000;
/** Idle engines are kept per kind: a threaded engine (arrows) must never end up in the Review's pool of parallel engines. */
const idle: StockfishEngine[] = [];
const idleThreaded: StockfishEngine[] = [];
const idleTimers = new Map<StockfishEngine, ReturnType<typeof setTimeout>>();

function takeIdle(threaded: boolean): StockfishEngine | undefined {
  const engine = (threaded ? idleThreaded : idle).pop();
  if (engine) {
    clearTimeout(idleTimers.get(engine));
    idleTimers.delete(engine);
  }
  return engine;
}

function putIdle(engine: StockfishEngine): void {
  (engine.threadCount > 1 ? idleThreaded : idle).push(engine);
  idleTimers.set(engine, setTimeout(() => {
    idleTimers.delete(engine);
    const list = engine.threadCount > 1 ? idleThreaded : idle;
    const index = list.indexOf(engine);
    if (index !== -1) list.splice(index, 1);
    engine.terminate();
  }, IDLE_TTL_MS));
}

/**
 * Borrowing an engine from the pool. `release()` cancels what is still running and gives the engine back to the pool; it is
 * idempotent, and a returned loan refuses any new computation (the engine may already be serving someone else).
 */
export class EngineLease {
  private engine: StockfishEngine | null;

  /** `background`: work the user is not waiting on (series analysis, computing ahead): it does not set Galahad's ring turning. */
  constructor(threads = 1, private readonly background = false) {
    this.engine = takeIdle(threads > 1) ?? new StockfishEngine(threads);
  }

  private active(): StockfishEngine {
    if (!this.engine) throw new Error("Analyse Stockfish interrompue.");
    return this.engine;
  }

  evaluate(fen: string, depth: number, timeoutMs?: number, fresh?: boolean): Promise<EngineEval> {
    return this.watched(this.active().evaluate(fen, depth, timeoutMs, fresh));
  }

  evaluateMultiPV(fen: string, depth: number, count?: number, budgetMs?: number, onProgress?: (lines: EngineEval[]) => void): Promise<EngineEval[]> {
    return this.watched(this.active().evaluateMultiPV(fen, depth, count, budgetMs, onProgress));
  }

  private watched<T>(work: Promise<T>): Promise<T> {
    return this.background ? work : trackEngineWork(work);
  }

  stop(): void {
    this.engine?.stop();
  }

  release(): void {
    const engine = this.engine;
    if (!engine) return;
    this.engine = null;
    engine.cancel();
    const threaded = engine.threadCount > 1;
    if ((threaded ? idleThreaded : idle).length < (threaded ? MAX_IDLE_THREADED : MAX_IDLE)) putIdle(engine);
    else engine.terminate();
  }
}

export const acquireEngine = (background = false) => new EngineLease(1, background);

/** The engine of the arrows: several threads where the machine allows it (a desktop browser), otherwise the usual one. */
export const acquireArrowEngine = (background = false) => new EngineLease(arrowThreads(), background);
