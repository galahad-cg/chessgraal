import { describe, it, expect } from 'vitest';
import {
  expectedScore,
  expectedScoreLoss,
  accuracyFromExpectedLosses,
  moveExpectedLoss,
} from '../lib/accuracy';
import type { ReviewMove } from '../lib/types';

// ─── expectedScore ────────────────────────────────────────────────────────────

describe('expectedScore', () => {
  it('retourne 1 si mate > 0 (le trait mate)', () => {
    expect(expectedScore(0, 1)).toBe(1);
    expect(expectedScore(-9999, 3)).toBe(1);
  });

  it('retourne 0 si mate <= 0 (le trait est maté)', () => {
    expect(expectedScore(0, 0)).toBe(0);
    expect(expectedScore(9999, -1)).toBe(0);
  });

  it('retourne ~0.5 pour score 0 sans mat', () => {
    expect(expectedScore(0, null)).toBeCloseTo(0.5, 5);
  });

  it('retourne > 0.5 pour un score positif', () => {
    expect(expectedScore(100, null)).toBeGreaterThan(0.5);
    expect(expectedScore(500, null)).toBeGreaterThan(0.5);
  });

  it('retourne < 0.5 pour un score négatif', () => {
    expect(expectedScore(-100, null)).toBeLessThan(0.5);
  });

  it('borne les scores extrêmes à ±2000 cp (pas de NaN ni d\'infini)', () => {
    const high = expectedScore(99999, null);
    const low = expectedScore(-99999, null);
    expect(Number.isFinite(high)).toBe(true);
    expect(Number.isFinite(low)).toBe(true);
    // Must be symmetric with respect to 0.5
    expect(high + low).toBeCloseTo(1, 5);
  });

  it('est monotone : un meilleur score donne un expected plus élevé', () => {
    const scores = [-400, -100, 0, 100, 400];
    const expected = scores.map((cp) => expectedScore(cp, null));
    for (let i = 1; i < expected.length; i++) {
      expect(expected[i]).toBeGreaterThan(expected[i - 1]);
    }
  });
});

// ─── expectedScoreLoss ───────────────────────────────────────────────────────
//
// NOTE on the convention: `after` is the score from the opponent's point of view
// (the one who plays next). The function does 1 - expectedScore(after) to
// bring it back to the point of view of the player who has just played.
// So if player A had 50 cp, and after their move the opponent has 50 cp,
// the real loss is NOT 0 because after.scoreCp = 50 → 1 - expected(50) < expected(50).
// For a zero loss, before and after must be perfectly symmetric.

describe('expectedScoreLoss', () => {
  it('est 0 quand le score avant = 0 et le score après (du côté adverse) = 0', () => {
    // Perfectly equal position, perfectly neutral move
    const equal = { scoreCp: 0, mate: null };
    expect(expectedScoreLoss(equal, equal)).toBeCloseTo(0, 5);
  });

  it('est positif quand le joueur perd du matériel (avant +100, après adverse +200)', () => {
    // before: mover is at +100 cp
    // after: opponent is at +200 cp → the mover lost ground
    const before = { scoreCp: 100, mate: null };
    const after  = { scoreCp: 200, mate: null };
    expect(expectedScoreLoss(before, after)).toBeGreaterThan(0);
  });

  it('ne peut pas être négatif', () => {
    // Case where the eval improves (« brilliant » move implied by the engine)
    const before = { scoreCp: -200, mate: null };
    const after  = { scoreCp: -100, mate: null };
    expect(expectedScoreLoss(before, after)).toBeGreaterThanOrEqual(0);
  });

  it('est borné à 100 (plage de perte maximale = 100 points de %)', () => {
    const before = { scoreCp: 2000, mate: null };
    const after  = { scoreCp: -2000, mate: null };
    expect(expectedScoreLoss(before, after)).toBeLessThanOrEqual(100);
  });

  it('gère le mat avant → aucun mat après (bévue catastrophique)', () => {
    const before = { scoreCp: 0, mate: 1 };    // we were going to mate
    const after  = { scoreCp: -500, mate: null }; // opponent advantage after the move
    expect(expectedScoreLoss(before, after)).toBeGreaterThan(0);
  });
});

// ─── accuracyFromExpectedLosses ───────────────────────────────────────────────

describe('accuracyFromExpectedLosses', () => {
  it('retourne 100 pour une liste vide', () => {
    expect(accuracyFromExpectedLosses([])).toBe(100);
  });

  it('retourne 100 pour des pertes nulles', () => {
    expect(accuracyFromExpectedLosses([0, 0, 0])).toBe(100);
  });

  it('reste presque nulle pour une perte de 100 sur tous les coups', () => {
    expect(accuracyFromExpectedLosses([100, 100])).toBeLessThan(5);
  });

  it('arrondit à 1 décimale', () => {
    const result = accuracyFromExpectedLosses([1, 2, 3]);
    expect(result).toBe(Math.round(result * 10) / 10);
  });

  it('note sévèrement une perte de 10 points à chaque coup', () => {
    expect(accuracyFromExpectedLosses([10, 10, 10])).toBeCloseTo(30.5, 1);
  });

  it('ne laisse pas les bons coups diluer les gaffes', () => {
    const repeat = (count: number, loss: number) => Array<number>(count).fill(loss);
    const messy = [...repeat(20, 0.3), ...repeat(5, 1.2), ...repeat(5, 3), ...repeat(11, 6), ...repeat(3, 13), ...repeat(4, 25)];
    const clean = [...repeat(30, 0.3), ...repeat(8, 1.2), ...repeat(2, 3)];
    expect(accuracyFromExpectedLosses(messy)).toBeLessThan(70);
    expect(accuracyFromExpectedLosses(clean)).toBeGreaterThan(90);
  });

  it('une seule gaffe totale ne ruine pas une partie propre', () => {
    const losses = [...Array<number>(39).fill(0.5), 90];
    expect(accuracyFromExpectedLosses(losses)).toBeGreaterThan(75);
  });

  it('est borné entre 0 et 100', () => {
    const result = accuracyFromExpectedLosses([200, 200]);
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThanOrEqual(100);
  });
});

// ─── moveExpectedLoss ─────────────────────────────────────────────────────────

describe('moveExpectedLoss', () => {
  const baseMove = {
    ply: 1,
    moveNumber: 1,
    color: 'w' as const,
    san: 'e4',
    uci: 'e2e4',
    fenBefore: '',
    fenAfter: '',
    cpLoss: 0,
    classification: 'best' as const,
    pv: [],
    tacticalMotifs: [],
  };

  it('retourne 0 pour un coup sans perte (position égale, coup neutre)', () => {
    // Score = 0 on both sides → loss = 0
    const move: ReviewMove = {
      ...baseMove,
      evalBefore: 0,
      evalAfterForMover: 0,
    };
    expect(moveExpectedLoss(move)).toBeCloseTo(0, 5);
  });

  it('retourne une perte positive pour un coup qui perd du matériel', () => {
    // Before: mover at +200 cp. After: -evalAfterForMover = opponent at +200 cp
    // (evalAfterForMover is the opponent's score negated again, stored as negative)
    const move: ReviewMove = {
      ...baseMove,
      evalBefore: 200,
      evalAfterForMover: -200, // opponent is at +200 after the move
    };
    expect(moveExpectedLoss(move)).toBeGreaterThan(0);
  });

  it('utilise evalBeforeMate quand défini', () => {
    const move: ReviewMove = {
      ...baseMove,
      evalBefore: 0,
      evalBeforeMate: 1,    // we were going to mate
      evalAfterForMover: 0, // but we did not mate
    };
    // Loss must be large (we had mate-in-1)
    expect(moveExpectedLoss(move)).toBeGreaterThan(0);
  });
});
