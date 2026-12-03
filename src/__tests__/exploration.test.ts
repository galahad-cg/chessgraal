import { describe, it, expect } from 'vitest';
import { classifyMove, evaluateMoveClassification } from '../lib/exploration';
import type { EngineEval } from '../lib/types';

describe('classifyMove', () => {
  it('ne regarde que le score attendu', () => {
    expect(classifyMove(3.9, false)).toBe('good');
    expect(classifyMove(4.1, false)).toBe('inaccuracy');
  });

  it('identifie un coup comme "best" si isBest est vrai et expectedLoss <= 1', () => {
    expect(classifyMove(0, true)).toBe('best');
    expect(classifyMove(0.8, true)).toBe('best');
  });

  it('identifie un coup comme "excellent" pour de faibles pertes', () => {
    expect(classifyMove(1.2, false)).toBe('excellent');
  });

  it('identifie un coup comme "good" pour des pertes modérées', () => {
    expect(classifyMove(3.5, false)).toBe('good');
  });

  it('identifie une imprécision "inaccuracy"', () => {
    expect(classifyMove(7.0, false)).toBe('inaccuracy');
  });

  it('identifie une erreur "mistake"', () => {
    expect(classifyMove(15.0, false)).toBe('mistake');
  });

  it('identifie une gaffe "blunder"', () => {
    expect(classifyMove(35.0, false)).toBe('blunder');
  });
});

describe('evaluateMoveClassification', () => {
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  it('classifie le meilleur coup en "best" et extrait le bestSan', () => {
    const before: EngineEval = {
      scoreCp: 20,
      mate: null,
      pv: ['e2e4', 'e7e5'],
      depth: 15,
    };
    // After e2e4, the opponent is at -20 cp
    const after: EngineEval = {
      scoreCp: -20,
      mate: null,
      pv: ['e7e5'],
      depth: 15,
    };

    const result = evaluateMoveClassification(before, after, 'e2e4', START_FEN);
    expect(result.classification).toBe('best');
    expect(result.bestUci).toBe('e2e4');
    expect(result.bestSan).toBe('e4');
    expect(result.cpLoss).toBe(0);
  });

  it('classifie une gaffe comme "blunder" avec l\'alternative bestSan', () => {
    const before: EngineEval = {
      scoreCp: 50,
      mate: null,
      pv: ['e2e4'],
      depth: 15,
    };
    // The player plays a move that gives the opponent an enormous advantage (+600 cp for the opponent)
    const after: EngineEval = {
      scoreCp: 600,
      mate: null,
      pv: ['d7d5'],
      depth: 15,
    };

    const result = evaluateMoveClassification(before, after, 'a2a3', START_FEN);
    expect(result.classification).toBe('blunder');
    expect(result.cpLoss).toBeGreaterThan(500);
    expect(result.bestSan).toBe('e4');
  });

  it("ne pénalise pas un coup qui garde le mat forcé", () => {
    const before: EngineEval = { scoreCp: 99900, mate: 1, pv: ["e2e4"], depth: 15 };
    // Mate in 2 instead of mate in 1: still forced, therefore « good » and not « inaccuracy ».
    const slower: EngineEval = { scoreCp: -99900, mate: -1, pv: [], depth: 15 };
    const kept = evaluateMoveClassification(before, slower, "a2a3", START_FEN);
    expect(kept.classification).toBe("good");
    expect(kept.cpLoss).toBe(0);
    // Another move that mates just as fast: excellent.
    const mated: EngineEval = { scoreCp: -100000, mate: 0, pv: [], depth: 15 };
    expect(evaluateMoveClassification(before, mated, "a2a3", START_FEN).classification).toBe("excellent");
    expect(evaluateMoveClassification(before, mated, "e2e4", START_FEN).classification).toBe("best");
    // The mate is lost: usual classification.
    const lost: EngineEval = { scoreCp: -300, mate: null, pv: [], depth: 15 };
    expect(evaluateMoveClassification(before, lost, "a2a3", START_FEN).classification).toBe("blunder");
  });
});

