import { Chess } from 'chess.js';
import type { ParsedGame } from './types';
import { L } from "./hints/core";

export function parsePgn(pgn: string): ParsedGame {
  const source = new Chess();
  source.loadPgn(pgn, { strict: false });
  const headers = source.getHeaders() as Record<string, string>;
  const verbose = source.history({ verbose: true });

  const initialFen = headers.SetUp === '1' && headers.FEN ? headers.FEN : undefined;
  const replay = initialFen ? new Chess(initialFen) : new Chess();
  const positions = [replay.fen()];
  const moves: ParsedGame['moves'] = [];

  for (const original of verbose) {
    const fenBefore = replay.fen();
    const moveNumber = replay.moveNumber();
    const move = replay.move({ from: original.from, to: original.to, promotion: original.promotion });
    if (!move) throw new Error(L(`Impossible de rejouer le coup ${original.san}`, `Cannot replay the move ${original.san}`));
    const fenAfter = replay.fen();
    positions.push(fenAfter);
    moves.push({
      san: move.san,
      uci: `${move.from}${move.to}${move.promotion ?? ''}`,
      color: move.color,
      fenBefore,
      fenAfter,
      moveNumber,
    });
  }

  if (!moves.length) throw new Error(L("Le PGN ne contient aucun coup exploitable.", "The PGN has no usable move."));
  return { headers, moves, positions };
}

export function uciToSan(fen: string, uci?: string): string | undefined {
  if (!uci || uci.length < 4) return undefined;
  try {
    const chess = new Chess(fen);
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return move?.san;
  } catch {
    return undefined;
  }
}
