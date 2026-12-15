import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EngineCancelledError, EngineCrashError, EngineTimeoutError, StockfishEngine } from '../lib/stockfish';
import { acquireEngine } from '../lib/enginePool';

class FakeWorker {
  static last: FakeWorker;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  sent: string[] = [];
  private listeners: ((event: MessageEvent) => void)[] = [];

  constructor(public url: string) {
    FakeWorker.last = this;
  }

  addEventListener(type: string, fn: (event: MessageEvent) => void) {
    if (type === 'message') this.listeners.push(fn);
  }
  removeEventListener(type: string, fn: (event: MessageEvent) => void) {
    this.listeners = this.listeners.filter((l) => l !== fn);
  }
  postMessage(msg: string) {
    this.sent.push(msg);
    if (msg === 'uci') this.emit('uciok');
    if (msg === 'isready') this.emit('readyok');
  }
  terminate() {}
  emit(line: string) {
    const event = { data: line } as MessageEvent;
    this.listeners.forEach((l) => l(event));
    this.onmessage?.(event);
  }
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe('StockfishEngine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('utilise BASE_URL pour le chemin du worker', () => {
    new StockfishEngine();
    expect(FakeWorker.last.url).toBe(`${import.meta.env.BASE_URL}engine/stockfish.js`);
  });

  it('met en file les appels concurrents au lieu de lever une erreur', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const first = engine.evaluate('fen1', 5);
    const second = engine.evaluate('fen2', 5);
    await flush();

    expect(worker.sent.filter((m) => m.startsWith('position'))).toEqual(['position fen fen1']);
    worker.emit('info depth 5 score cp 10 pv e2e4');
    worker.emit('bestmove e2e4');
    await expect(first).resolves.toMatchObject({ scoreCp: 10 });

    await flush();
    expect(worker.sent.filter((m) => m.startsWith('position'))).toEqual(['position fen fen1', 'position fen fen2']);
    worker.emit('info depth 5 score cp -20 pv d2d4');
    worker.emit('bestmove d2d4');
    await expect(second).resolves.toMatchObject({ scoreCp: -20 });
  });

  it('n’envoie ucinewgame qu’une fois par worker', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    for (const fen of ['fen1', 'fen2']) {
      const run = engine.evaluate(fen, 5);
      await flush();
      worker.emit('info depth 5 score cp 1 pv e2e4');
      worker.emit('bestmove e2e4');
      await run;
    }
    expect(worker.sent.filter((m) => m === 'ucinewgame')).toHaveLength(1);
  });

  it('vide la table de transposition avant une recherche fresh', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const run = engine.evaluate('fen1', 5, undefined, true);
    await flush();
    worker.emit('info depth 5 score cp 1 pv e2e4');
    worker.emit('bestmove e2e4');
    await run;
    expect(worker.sent.slice(-3)).toEqual(['ucinewgame', 'position fen fen1', 'go depth 5']);
  });

  it('vide la table de transposition avant les variantes d’une autre position', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const run = engine.evaluateMultiPV('fen1', 5, 3);
    await flush();
    worker.emit('info depth 5 multipv 1 score cp 1 pv e2e4');
    worker.emit('bestmove e2e4');
    await run;
    expect(worker.sent.slice(worker.sent.indexOf('position fen fen1') - 1)).toEqual(['ucinewgame', 'position fen fen1', 'go depth 5', 'setoption name MultiPV value 1']);
  });

  it('garde la table de transposition quand on approfondit la même position, et seulement alors', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const search = async (fen: string, depth: number) => {
      const run = engine.evaluateMultiPV(fen, depth, 3);
      await flush();
      worker.emit(`info depth ${depth} multipv 1 score cp 1 pv e2e4`);
      worker.emit('bestmove e2e4');
      await run;
    };
    const resets = () => worker.sent.filter((m) => m === 'ucinewgame').length;
    await search('fen1', 5);
    const afterFirst = resets();
    await search('fen1', 8);
    expect(resets()).toBe(afterFirst);
    await search('fen2', 8);
    expect(resets()).toBe(afterFirst + 1);
    // Any other search in between leaves the table to somebody else's position.
    const single = engine.evaluate('fen2', 5);
    await flush();
    worker.emit('info depth 5 score cp 10 pv e2e4');
    worker.emit('bestmove e2e4');
    await single;
    await search('fen2', 8);
    expect(resets()).toBe(afterFirst + 2);
  });

  it('annonce les variantes dès qu’une profondeur assez stable est complète, puis le résultat final', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const seen: number[] = [];
    // Each report comes well after the previous one.
    let clock = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1000));
    const run = engine.evaluateMultiPV('fen1', 20, 2, undefined, (lines) => seen.push(lines[0].depth));
    await flush();
    for (const depth of [8, 12, 13, 14, 15, 16]) {
      worker.emit(`info depth ${depth} multipv 1 score cp 10 pv e2e4 e7e5`);
      // A report waits for the second line to reach the same depth.
      worker.emit(`info depth ${depth} multipv 2 score cp 5 pv d2d4 d7d5`);
    }
    worker.emit('info depth 17 multipv 1 score cp 12 pv e2e4 e7e5');
    expect(seen).toEqual([12, 14, 16]);
    worker.emit('info depth 17 multipv 2 score cp 6 pv d2d4 d7d5');
    expect(seen).toEqual([12, 14, 16]);
    worker.emit('bestmove e2e4');
    const result = await run;
    expect(result.map((line) => line.depth)).toEqual([17, 17]);
    vi.restoreAllMocks();
  });

  it('saute une annonce trop proche de la précédente', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const seen: number[] = [];
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const run = engine.evaluateMultiPV('fen1', 20, 1, undefined, (lines) => seen.push(lines[0].depth));
    await flush();
    for (const depth of [12, 14, 16]) worker.emit(`info depth ${depth} multipv 1 score cp 10 pv e2e4`);
    expect(seen).toEqual([12]);
    vi.mocked(Date.now).mockReturnValue(2000);
    worker.emit('info depth 18 multipv 1 score cp 10 pv e2e4');
    expect(seen).toEqual([12, 18]);
    worker.emit('bestmove e2e4');
    await run;
    vi.restoreAllMocks();
  });

  it('n’annonce rien à la profondeur demandée : le résultat final suffit', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const seen: number[] = [];
    vi.spyOn(Date, 'now').mockImplementation(() => Math.random() * 1e9 + 1e10);
    const run = engine.evaluateMultiPV('fen1', 14, 1, undefined, (lines) => seen.push(lines[0].depth));
    await flush();
    worker.emit('info depth 12 multipv 1 score cp 10 pv e2e4');
    worker.emit('info depth 14 multipv 1 score cp 10 pv e2e4');
    worker.emit('bestmove e2e4');
    await run;
    expect(seen).toEqual([12]);
    vi.restoreAllMocks();
  });

  it('agrandit la table de transposition une seule fois pour les variantes', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    for (let i = 0; i < 2; i++) {
      const run = engine.evaluateMultiPV('fen1', 5, 1);
      await flush();
      worker.emit('info depth 5 multipv 1 score cp 1 pv e2e4');
      worker.emit('bestmove e2e4');
      await run;
    }
    expect(worker.sent.filter((line) => line.startsWith('setoption name Hash'))).toEqual(['setoption name Hash value 64']);
  });

  it('le moteur à plusieurs threads charge son propre build et règle Threads', async () => {
    const engine = new StockfishEngine(4);
    const worker = FakeWorker.last;
    await flush();
    expect(worker.url).toMatch(/engine\/mt\/stockfish\.js$/);
    expect(worker.sent).toContain('setoption name Threads value 4');
    const run = engine.evaluateMultiPV('fen1', 5, 1);
    await flush();
    worker.emit('info depth 5 multipv 1 score cp 1 pv e2e4');
    worker.emit('bestmove e2e4');
    await run;
    expect(worker.sent).toContain('setoption name Hash value 64');
  });

  it('un build à plusieurs threads qui plante repart en un seul thread, et le signale', async () => {
    const { arrowThreads } = await import('../lib/engineThreads');
    const engine = new StockfishEngine(4);
    const crashed = FakeWorker.last;
    await flush();
    crashed.onerror?.({ message: 'no SharedArrayBuffer' } as ErrorEvent);
    const run = engine.evaluateMultiPV('fen1', 5, 1);
    await flush();
    const restarted = FakeWorker.last;
    expect(restarted).not.toBe(crashed);
    expect(restarted.url).toMatch(/engine\/stockfish\.js$/);
    expect(restarted.sent.some((line) => line.startsWith('setoption name Threads'))).toBe(false);
    expect(engine.threadCount).toBe(1);
    expect(arrowThreads()).toBe(1);
    restarted.emit('info depth 5 multipv 1 score cp 1 pv e2e4');
    restarted.emit('bestmove e2e4');
    await run;
  });

  it('relance le worker après un plantage', async () => {
    const engine = new StockfishEngine();
    const crashed = FakeWorker.last;
    const first = engine.evaluate('fen1', 5).catch((e: Error) => e);
    await flush();
    crashed.onerror?.({ message: 'boom' } as ErrorEvent);
    const crash = await first;
    expect(crash).toBeInstanceOf(EngineCrashError);
    expect((crash as EngineCrashError).message).not.toContain('boom');

    const second = engine.evaluate('fen2', 5);
    await flush();
    const restarted = FakeWorker.last;
    expect(restarted).not.toBe(crashed);
    restarted.emit('info depth 5 score cp 7 pv e2e4');
    restarted.emit('bestmove e2e4');
    await expect(second).resolves.toMatchObject({ scoreCp: 7 });
  });

  it('ignore la sortie tardive d’un calcul expiré', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const first = engine.evaluate('fen1', 1);
    const firstResult = first.catch((e: Error) => e);
    await flush();

    await vi.advanceTimersByTimeAsync(30000);
    expect(await firstResult).toBeInstanceOf(EngineTimeoutError);

    const second = engine.evaluate('fen2', 1);
    await flush();
    // late output of the old computation
    worker.emit('info depth 1 score cp 999 pv a2a3');
    worker.emit('bestmove a2a3');
    await flush();
    // output of the new computation
    worker.emit('info depth 1 score cp 42 pv e2e4');
    worker.emit('bestmove e2e4');

    await expect(second).resolves.toMatchObject({ scoreCp: 42 });
  });

  it('ne compte pas dans le délai le temps où la page est masquée (écran verrouillé)', async () => {
    let hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    const setHidden = (value: boolean) => { hidden = value; document.dispatchEvent(new Event('visibilitychange')); };
    try {
      const engine = new StockfishEngine();
      const worker = FakeWorker.last;
      let settled: unknown = 'pending';
      const run = engine.evaluate('fen1', 1).then((value) => { settled = value; }, (error: unknown) => { settled = error; });
      await flush();
      await vi.advanceTimersByTimeAsync(10000);
      setHidden(true);
      await vi.advanceTimersByTimeAsync(120000);
      setHidden(false);
      // On return, the delay restarts: the engine has time to finish.
      await vi.advanceTimersByTimeAsync(25000);
      expect(settled).toBe('pending');
      worker.emit('info depth 1 score cp 12 pv e2e4');
      worker.emit('bestmove e2e4');
      await run;
      expect(settled).toMatchObject({ scoreCp: 12 });

      // Page stayed visible: the delay expires as before.
      const late = engine.evaluate('fen2', 1).catch((error: Error) => error);
      await flush();
      await vi.advanceTimersByTimeAsync(30000);
      expect(await late).toBeInstanceOf(EngineTimeoutError);
    } finally {
      delete (document as { hidden?: boolean }).hidden;
    }
  });
  it('expire malgré des allers-retours répétés (moteur planté, téléphone quitté puis repris)', async () => {
    let hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    try {
      const engine = new StockfishEngine();
      const run = engine.evaluate('fen1', 1).catch((error: Error) => error);
      await flush();
      for (let i = 0; i < 6; i++) {
        await vi.advanceTimersByTimeAsync(12000);
        hidden = true;
        await vi.advanceTimersByTimeAsync(5000);
        hidden = false;
      }
      await vi.advanceTimersByTimeAsync(30000);
      expect(await run).toBeInstanceOf(EngineTimeoutError);
    } finally {
      delete (document as { hidden?: boolean }).hidden;
    }
  });

  it('cancel() abandonne le calcul en cours et la file, puis le worker resert', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const running = engine.evaluate('fen1', 5).catch((e: Error) => e);
    const queued = engine.evaluate('fen2', 5).catch((e: Error) => e);
    await flush();
    engine.cancel();
    expect(await running).toBeInstanceOf(EngineCancelledError);
    expect(await queued).toBeInstanceOf(EngineCancelledError);
    expect(worker.sent).toContain('stop');

    const next = engine.evaluate('fen3', 5);
    await flush();
    // Nothing is sent as long as the abandoned computation has not returned its bestmove.
    expect(worker.sent.filter((m) => m.startsWith('position'))).toEqual(['position fen fen1']);
    worker.emit('info depth 5 score cp 999 pv a2a3');
    worker.emit('bestmove a2a3');
    await flush();
    expect(worker.sent.filter((m) => m.startsWith('position'))).toEqual(['position fen fen1', 'position fen fen3']);
    worker.emit('info depth 5 score cp 12 pv e2e4');
    worker.emit('bestmove e2e4');
    await expect(next).resolves.toMatchObject({ scoreCp: 12 });
  });

  it('remet MultiPV à 1 seulement après l’arrêt complet des variantes abandonnées', async () => {
    const engine = new StockfishEngine();
    const worker = FakeWorker.last;
    const running = engine.evaluateMultiPV('fen1', 5, 3).catch((e: Error) => e);
    await flush();
    engine.cancel();
    await running;
    expect(worker.sent.at(-1)).toBe('stop');
    worker.emit('bestmove e2e4');
    expect(worker.sent.at(-1)).toBe('setoption name MultiPV value 1');
  });

  it('relance le worker si le calcul abandonné ne s’arrête jamais', async () => {
    const engine = new StockfishEngine();
    const stuck = FakeWorker.last;
    const running = engine.evaluate('fen1', 5).catch((e: Error) => e);
    await flush();
    engine.cancel();
    await running;

    const next = engine.evaluate('fen2', 5);
    await vi.advanceTimersByTimeAsync(5000);
    const restarted = FakeWorker.last;
    expect(restarted).not.toBe(stuck);
    restarted.emit('info depth 5 score cp 5 pv e2e4');
    restarted.emit('bestmove e2e4');
    await expect(next).resolves.toMatchObject({ scoreCp: 5 });
  });

  it('terminate() libère le calcul qui attendait l’arrêt du précédent', async () => {
    const engine = new StockfishEngine();
    const running = engine.evaluate('fen1', 5).catch((e: Error) => e);
    await flush();
    engine.cancel();
    await running;

    const next = engine.evaluate('fen2', 5).catch((e: Error) => e);
    await flush();
    engine.terminate();
    expect(await next).toBeInstanceOf(EngineCancelledError);
  });

  it('le pool réutilise le worker rendu et refuse un emprunt déjà rendu', async () => {
    const first = acquireEngine();
    const worker = FakeWorker.last;
    first.release();
    first.release();
    const second = acquireEngine();
    expect(FakeWorker.last).toBe(worker);
    expect(() => first.evaluate('fen1', 5)).toThrow();
    const run = second.evaluate('fen1', 5);
    await flush();
    worker.emit('info depth 5 score cp 3 pv e2e4');
    worker.emit('bestmove e2e4');
    await expect(run).resolves.toMatchObject({ scoreCp: 3 });
    second.release();
  });
});

describe('StockfishEngine : délai personnalisé', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('respecte le délai passé en paramètre', async () => {
    const engine = new StockfishEngine();
    const run = engine.evaluate('fen1', 5, 90000).catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(60000);
    let settled = false;
    void run.then(() => { settled = true; });
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(31000);
    expect(await run).toBeInstanceOf(EngineTimeoutError);
  });
});
