import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getCachedEvaluation, cacheEvaluation, cacheEvaluations, clearEvaluationCache } from '../lib/evaluationCache';
import type { EngineEval } from '../lib/types';

const FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';

const makeEval = (overrides: Partial<EngineEval> = {}): EngineEval => ({
  scoreCp: 30,
  mate: null,
  pv: ['e7e5'],
  depth: 15,
  ...overrides,
});

beforeEach(() => {
  clearEvaluationCache();
});

afterEach(() => {
  clearEvaluationCache();
});

// ─── getCachedEvaluation ──────────────────────────────────────────────────────

describe('getCachedEvaluation', () => {
  it('retourne undefined si le cache est vide', () => {
    expect(getCachedEvaluation(FEN, 15)).toBeUndefined();
  });

  it('retourne l\'entrée après mise en cache', () => {
    const eval_ = makeEval();
    cacheEvaluation(FEN, 15, eval_);
    expect(getCachedEvaluation(FEN, 15)).toEqual(eval_);
  });

  it('retourne undefined si la profondeur demandée est supérieure à celle en cache', () => {
    cacheEvaluation(FEN, 15, makeEval({ depth: 10 }));
    expect(getCachedEvaluation(FEN, 20)).toBeUndefined();
  });

  it('retourne l\'entrée si depth en cache est supérieure ou égale à celle demandée', () => {
    const eval_ = makeEval({ depth: 20 });
    cacheEvaluation(FEN, 20, eval_);
    expect(getCachedEvaluation(FEN, 15)).toEqual(eval_);
  });

  it('distingue deux FEN différentes', () => {
    const OTHER_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    cacheEvaluation(FEN, 15, makeEval({ scoreCp: 30 }));
    cacheEvaluation(OTHER_FEN, 15, makeEval({ scoreCp: -5 }));

    expect(getCachedEvaluation(FEN, 15)?.scoreCp).toBe(30);
    expect(getCachedEvaluation(OTHER_FEN, 15)?.scoreCp).toBe(-5);
  });
});

// ─── cacheEvaluation ─────────────────────────────────────────────────────────

describe('cacheEvaluation', () => {
  it('n\'écrase pas une entrée plus profonde avec une moins profonde', () => {
    const deep = makeEval({ depth: 20, scoreCp: 99 });
    const shallow = makeEval({ depth: 5, scoreCp: 1 });
    cacheEvaluation(FEN, 20, deep);
    cacheEvaluation(FEN, 5, shallow);
    expect(getCachedEvaluation(FEN, 5)?.scoreCp).toBe(99); // the deepest one must remain
  });

  it('remplace une entrée moins profonde par une plus profonde', () => {
    const shallow = makeEval({ depth: 5, scoreCp: 1 });
    const deep = makeEval({ depth: 20, scoreCp: 99 });
    cacheEvaluation(FEN, 5, shallow);
    cacheEvaluation(FEN, 20, deep);
    expect(getCachedEvaluation(FEN, 20)?.scoreCp).toBe(99);
  });

  it('ignore un EngineEval invalide (depth manquant)', () => {
    // @ts-expect-error – test volontairement invalide
    cacheEvaluation(FEN, 15, { scoreCp: 0, pv: [] });
    expect(getCachedEvaluation(FEN, 15)).toBeUndefined();
  });

  it('ignore un EngineEval avec pv non-array', () => {
    // @ts-expect-error – test volontairement invalide
    cacheEvaluation(FEN, 15, { scoreCp: 0, depth: 10, mate: null, pv: 'e4' });
    expect(getCachedEvaluation(FEN, 15)).toBeUndefined();
  });

  it('accepte mate: null et mate: 0', () => {
    cacheEvaluation(FEN, 15, makeEval({ mate: null }));
    expect(getCachedEvaluation(FEN, 15)?.mate).toBeNull();

    clearEvaluationCache();
    cacheEvaluation(FEN, 15, makeEval({ mate: 0 }));
    expect(getCachedEvaluation(FEN, 15)?.mate).toBe(0);
  });
});

// ─── clearEvaluationCache ────────────────────────────────────────────────────

describe('clearEvaluationCache', () => {
  it('supprime toutes les entrées', () => {
    cacheEvaluation(FEN, 15, makeEval());
    clearEvaluationCache();
    expect(getCachedEvaluation(FEN, 15)).toBeUndefined();
  });
});


describe('cacheEvaluations', () => {
  const OTHER_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  it('enregistre plusieurs positions en une seule écriture, sans écraser une analyse plus profonde', () => {
    cacheEvaluation(FEN, 20, makeEval({ depth: 20, scoreCp: 40 }));
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    cacheEvaluations([[FEN, makeEval({ depth: 12, scoreCp: 10 })], [OTHER_FEN, makeEval({ depth: 12, scoreCp: -5 })]]);
    expect(setItem).toHaveBeenCalledTimes(1);
    setItem.mockRestore();
    expect(getCachedEvaluation(FEN, 15)?.scoreCp).toBe(40);
    expect(getCachedEvaluation(OTHER_FEN, 12)?.scoreCp).toBe(-5);
  });
});
