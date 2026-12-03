import { describe, it, expect } from 'vitest';
import { parsePgn, uciToSan } from '../lib/pgn';

// Minimal valid PGN – 4-move game (Scholar's Mate)
const SCHOLARS_MATE_PGN = `
[Event "Test"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0
`;

// PGN with an Italian opening (8 moves)
const ITALIAN_PGN = `
1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 *
`;

// FEN after 1.e4 (standard position)
const FEN_AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';

// ─── parsePgn ─────────────────────────────────────────────────────────────────

describe('parsePgn', () => {
  it('parse un PGN valide et retourne des headers, moves, positions', () => {
    const game = parsePgn(SCHOLARS_MATE_PGN);
    expect(game.headers).toBeDefined();
    expect(Array.isArray(game.moves)).toBe(true);
    expect(Array.isArray(game.positions)).toBe(true);
  });

  it('retourne les headers corrects', () => {
    const game = parsePgn(SCHOLARS_MATE_PGN);
    expect(game.headers.White).toBe('Alice');
    expect(game.headers.Black).toBe('Bob');
    expect(game.headers.Result).toBe('1-0');
  });

  it('produit N+1 positions pour N coups (position initiale + après chaque coup)', () => {
    const game = parsePgn(SCHOLARS_MATE_PGN);
    expect(game.positions.length).toBe(game.moves.length + 1);
  });

  it('le nombre de coups correspond au PGN (Scholar\'s Mate = 7 demi-coups)', () => {
    const game = parsePgn(SCHOLARS_MATE_PGN);
    expect(game.moves.length).toBe(7); // 4 White + 3 Black (Qxf7# is the 7th)
  });

  it('chaque coup a les champs requis (san, uci, color, fenBefore, fenAfter, moveNumber)', () => {
    const game = parsePgn(SCHOLARS_MATE_PGN);
    for (const move of game.moves) {
      expect(move.san).toBeTruthy();
      expect(move.uci).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
      expect(['w', 'b']).toContain(move.color);
      expect(move.fenBefore).toBeTruthy();
      expect(move.fenAfter).toBeTruthy();
      expect(typeof move.moveNumber).toBe('number');
    }
  });

  it('les couleurs alternent correctement en commençant par les Blancs', () => {
    const game = parsePgn(SCHOLARS_MATE_PGN);
    game.moves.forEach((move, i) => {
      expect(move.color).toBe(i % 2 === 0 ? 'w' : 'b');
    });
  });

  it('le moveNumber correspond au numéro de coup PGN', () => {
    const game = parsePgn(ITALIAN_PGN);
    expect(game.moves[0].moveNumber).toBe(1); // 1. e4
    expect(game.moves[2].moveNumber).toBe(2); // 2. Nf3
    expect(game.moves[6].moveNumber).toBe(4); // 4. c3
  });

  it('la position initiale est la FEN de départ standard', () => {
    const game = parsePgn(SCHOLARS_MATE_PGN);
    expect(game.positions[0]).toMatch(/^rnbqkbnr\/pppppppp/);
  });

  it('fenBefore du premier coup = position initiale', () => {
    const game = parsePgn(SCHOLARS_MATE_PGN);
    expect(game.moves[0].fenBefore).toBe(game.positions[0]);
  });

  it('fenAfter du premier coup = positions[1]', () => {
    const game = parsePgn(SCHOLARS_MATE_PGN);
    expect(game.moves[0].fenAfter).toBe(game.positions[1]);
  });

  it('lance une erreur pour un PGN vide ou sans coup', () => {
    expect(() => parsePgn('')).toThrow();
    expect(() => parsePgn('[Event "Empty"]\n\n*')).toThrow('aucun coup');
  });

  it('parse une ouverture italienne complète (8 demi-coups)', () => {
    const game = parsePgn(ITALIAN_PGN);
    expect(game.moves.length).toBe(8);
  });
});

// ─── uciToSan ─────────────────────────────────────────────────────────────────

describe('uciToSan', () => {
  it('convertit e7e5 en e5 depuis la position après 1.e4', () => {
    // FEN_AFTER_E4 = position with Black to move
    expect(uciToSan(FEN_AFTER_E4, 'e7e5')).toBe('e5');
  });

  it('retourne undefined pour un UCI invalide (trop court)', () => {
    expect(uciToSan(FEN_AFTER_E4, 'e7')).toBeUndefined();
  });

  it('retourne undefined si uci est undefined', () => {
    expect(uciToSan(FEN_AFTER_E4, undefined)).toBeUndefined();
  });

  it('retourne undefined si le coup n\'est pas légal dans la position', () => {
    // e1e8 is not legal from the starting position
    expect(uciToSan(FEN_AFTER_E4, 'e1e8')).toBeUndefined();
  });

  it('convertit une promotion (uci avec pièce de promotion)', () => {
    // White pawn on a7, black king on h8, white king on h1 → a7a8q is legal
    const FEN_PROMO = '7k/P7/8/8/8/8/8/7K w - - 0 1';
    const san = uciToSan(FEN_PROMO, 'a7a8q');
    expect(san).toBe('a8=Q+'); // queen promotion with check (king on h8 on the diagonal)
  });
});
