import { describe, expect, it } from "vitest";
import { Chess, type Square } from "chess.js";
import { legalCaptureSquares, legalCapturesOn, legalMoves, legalMovesWithAfter } from "../lib/legalMoves";

const FIELDS = ["color", "from", "to", "piece", "captured", "promotion", "flags", "san", "lan", "before", "after"] as const;

const SPECIAL = [
  "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1", // castling on both sides
  "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3", // en passant capture
  "r1b1k2r/pP4pp/8/8/8/8/5PPP/4K2R w Kk - 0 1", // promotions, with and without capture
  "4k3/8/8/8/8/8/1q6/K7 w - - 0 1", // king in check
  "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", // back-rank mate
  "k7/8/1Q6/8/8/8/8/7K w - - 0 1", // pat possible
  "N3k2N/8/8/8/8/8/8/N3K2N w - - 0 1", // knight disambiguation
];

function expectSameAsVerbose(position: Chess) {
  const expected = position.moves({ verbose: true });
  const actual = legalMoves(position);
  expect(actual).toHaveLength(expected.length);
  actual.forEach((move, i) => {
    for (const field of FIELDS) expect([field, move[field]]).toEqual([field, expected[i][field]]);
    expect("captured" in move).toBe("captured" in expected[i]);
    expect("promotion" in move).toBe("promotion" in expected[i]);
  });
}

describe("legalMoves", () => {
  it("rend exactement les coups verbeux de chess.js sur des positions particulières", () => {
    for (const fen of SPECIAL) expectSameAsVerbose(new Chess(fen));
  });

  it("rend exactement les coups verbeux de chess.js le long de parties aléatoires", { timeout: 30000 }, () => {
    let seed = 12345;
    const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let game = 0; game < 4; game++) {
      const position = new Chess();
      for (let ply = 0; ply < 80 && !position.isGameOver(); ply++) {
        expectSameAsVerbose(position);
        const moves = position.moves({ verbose: true });
        position.move(moves[Math.floor(random() * moves.length)]);
      }
    }
  });
});

describe("legalMovesWithAfter", () => {
  it("rend les mêmes coups que legalMoves et laisse la position intacte", () => {
    for (const fen of SPECIAL) {
      const position = new Chess(fen);
      position.move(position.moves()[0]);
      const history = position.history();
      const before = position.fen();
      const expected = position.moves({ verbose: true });
      const actual = legalMovesWithAfter(position);
      expect(position.fen()).toBe(before);
      expect(position.history()).toEqual(history);
      actual.forEach((move, i) => { for (const field of FIELDS) expect([field, move[field]]).toEqual([field, expected[i][field]]); });
      expect(actual).toHaveLength(expected.length);
      expect(position.isThreefoldRepetition()).toBe(false);
    }
  });
});

describe("legalCapturesOn and legalCaptureSquares", () => {
  const SQUARES = ["a", "b", "c", "d", "e", "f", "g", "h"].flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}` as Square));

  function expectSameAsVerbose(position: Chess) {
    const verbose = position.moves({ verbose: true });
    for (const square of SQUARES) {
      const expected = verbose.filter((move) => move.to === square && move.captured).map((move) => `${move.from}${move.piece}`);
      const actual = legalCapturesOn(position, square).map(({ from, piece }) => `${from}${piece}`);
      // Promotions appear four times in chess.js, once here per generated move: the set of capturers is what counts.
      expect([...new Set(actual)].sort()).toEqual([...new Set(expected)].sort());
      const own = position.get(square);
      if (own?.color === position.turn()) {
        expect(new Set(legalCaptureSquares(position, square))).toEqual(new Set(position.moves({ square, verbose: true }).filter((move) => move.captured).map((move) => move.to)));
      }
    }
  }

  it("rend les mêmes captures que les coups verbeux de chess.js sur des positions particulières", () => {
    for (const fen of SPECIAL) expectSameAsVerbose(new Chess(fen));
  });

  it("rend les mêmes captures le long de parties aléatoires", { timeout: 30000 }, () => {
    let seed = 777;
    const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let game = 0; game < 3; game++) {
      const position = new Chess();
      for (let ply = 0; ply < 70 && !position.isGameOver(); ply++) {
        expectSameAsVerbose(position);
        const moves = position.moves({ verbose: true });
        position.move(moves[Math.floor(random() * moves.length)]);
      }
    }
  });
});
