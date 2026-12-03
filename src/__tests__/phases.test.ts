import { describe, it, expect } from 'vitest';
import { countPieces, phasesForMoves } from '../lib/phases';

// Reference FEN: starting position (12 major/minor pieces excluding kings and pawns)
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// FEN after 1.e4: still 12 pieces
const AFTER_E4_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
// Endgame FEN: only R+R left (2 pieces)
const ROOK_ENDGAME_FEN = '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1';
// Light endgame FEN: 4 pieces (2 knights + 2 bishops)
const MINOR_ENDGAME_FEN = '4k3/8/8/4b3/4N3/8/8/4K3 w - - 0 1';

// ─── countPieces ─────────────────────────────────────────────────────────────

describe('countPieces', () => {
  it('compte 14 pièces en position de départ (q×2, r×4, b×4, n×4)', () => {
    // qrbnQRBN : 2 dames + 4 tours + 4 fous + 4 cavaliers = 14
    expect(countPieces(START_FEN)).toBe(14);
  });

  it('compte 14 pièces après 1.e4 (aucune pièce échangée)', () => {
    expect(countPieces(AFTER_E4_FEN)).toBe(14);
  });

  it('compte 2 tours dans la finale tour vs tour', () => {
    // R3K2R = 2 rooks only (kings and empty squares not counted)
    expect(countPieces(ROOK_ENDGAME_FEN)).toBe(2);
  });

  it('compte 2 pour une finale cavalier vs fou', () => {
    expect(countPieces(MINOR_ENDGAME_FEN)).toBe(2);
  });

  it('retourne 0 pour une FEN avec uniquement des rois', () => {
    expect(countPieces('4k3/8/8/8/8/8/8/4K3 w - - 0 1')).toBe(0);
  });

  it('ne compte pas les pions', () => {
    // All pawns + kings: no major/minor piece
    expect(countPieces('4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1')).toBe(0);
  });
});

// ─── phasesForMoves ──────────────────────────────────────────────────────────

describe('phasesForMoves', () => {
  it('retourne un tableau vide pour aucun coup', () => {
    expect(phasesForMoves([])).toEqual([]);
  });

  it('classifie les premiers coups comme ouverture (position de départ, ply ≤ 20)', () => {
    const moves = Array.from({ length: 5 }, (_, i) => ({
      fenBefore: START_FEN,
      ply: i + 1,
    }));
    const phases = phasesForMoves(moves);
    expect(phases.every((p) => p === 'opening')).toBe(true);
  });

  it('passe en milieu de partie après 20 demi-coups', () => {
    const move = { fenBefore: START_FEN, ply: 21 };
    const [phase] = phasesForMoves([move]);
    expect(phase).toBe('middlegame');
  });

  it('classifie directement en finale si ≤ 6 pièces (peu importe le ply)', () => {
    const move = { fenBefore: ROOK_ENDGAME_FEN, ply: 1 };
    const [phase] = phasesForMoves([move]);
    expect(phase).toBe('endgame');
  });

  it('est monotone : ne revient jamais en arrière (opening → middlegame → endgame)', () => {
    const moves = [
      { fenBefore: START_FEN, ply: 1 },          // opening
      { fenBefore: START_FEN, ply: 21 },          // middlegame
      { fenBefore: ROOK_ENDGAME_FEN, ply: 30 },   // endgame
      // A dummy move in a "starting position" with a low ply must NOT go back to opening
      { fenBefore: START_FEN, ply: 1 },
    ];
    const phases = phasesForMoves(moves);
    expect(phases[0]).toBe('opening');
    expect(phases[1]).toBe('middlegame');
    expect(phases[2]).toBe('endgame');
    expect(phases[3]).toBe('endgame'); // monotonic: stays in the endgame
  });

  it('passe en milieu si les pièces tombent sous le seuil ouverture (< 12)', () => {
    // 2r+2n+2R+2N = 8 pieces → between 7 and 11 → middlegame (not opening because < 12, not endgame because > 6)
    // FEN: rooks+knights of both sides, ply 5 (≤ 20 but not enough pieces for the opening)
    const FEN_8_PIECES = 'rn2k1nr/pppppppp/8/8/8/8/PPPPPPPP/RN2K1NR w KQkq - 0 5';
    expect(countPieces(FEN_8_PIECES)).toBe(8); // r×2 + n×2 + R×2 + N×2 = 8
    const [phase] = phasesForMoves([{ fenBefore: FEN_8_PIECES, ply: 5 }]);
    expect(phase).toBe('middlegame');
  });
});
