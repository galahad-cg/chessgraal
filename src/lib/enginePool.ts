import { StockfishEngine } from "./stockfish";
import type { EngineEval } from "./types";

/** Engines kept ready between two computations: starting a worker (WASM + UCI) costs far more than a short search. */
const MAX_IDLE = 2;
/** An engine left idle for longer is stopped: each worker keeps its WASM and its table in memory. */
const IDLE_TTL_MS = 60_000;
const idle: StockfishEngine[] = [];
const idleTimers = new Map<StockfishEngine, ReturnType<typeof setTimeout>>();

function takeIdle(): StockfishEngine | undefined {
  const engine = idle.pop();
  if (engine) {
    clearTimeout(idleTimers.get(engine));
    idleTimers.delete(engine);
  }
  return engine;
}

function putIdle(engine: StockfishEngine): void {
  idle.push(engine);
  idleTimers.set(engine, setTimeout(() => {
    idleTimers.delete(engine);
    const index = idle.indexOf(engine);
    if (index !== -1) idle.splice(index, 1);
    engine.terminate();
  }, IDLE_TTL_MS));
}

/**
 * Borrowing an engine from the pool. `release()` cancels what is still running and gives the engine back to the pool; it is
 * idempotent, and a returned loan refuses any new computation (the engine may already be serving someone else).
 */
export class EngineLease {
  private engine: StockfishEngine | null;

  constructor() {
    this.engine = takeIdle() ?? new StockfishEngine();
  }

  private active(): StockfishEngine {
    if (!this.engine) throw new Error("Analyse Stockfish interrompue.");
    return this.engine;
  }

  evaluate(fen: string, depth: number, timeoutMs?: number, fresh?: boolean): Promise<EngineEval> {
    return this.active().evaluate(fen, depth, timeoutMs, fresh);
  }

  evaluateMultiPV(fen: string, depth: number, count?: number, budgetMs?: number, onProgress?: (lines: EngineEval[]) => void): Promise<EngineEval[]> {
    return this.active().evaluateMultiPV(fen, depth, count, budgetMs, onProgress);
  }

  stop(): void {
    this.engine?.stop();
  }

  release(): void {
    const engine = this.engine;
    if (!engine) return;
    this.engine = null;
    engine.cancel();
    if (idle.length < MAX_IDLE) putIdle(engine);
    else engine.terminate();
  }
}

export const acquireEngine = () => new EngineLease();
