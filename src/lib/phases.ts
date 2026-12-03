/**
 * Splitting of a game into phases (opening, middlegame, endgame).
 *
 * There is no universal definition: this split is a simple, transparent heuristic, specific to Chessgraal,
 * based on the number of pieces (queens, rooks, bishops, knights of both sides) and the move number:
 *  - endgame: 6 pieces or fewer;
 *  - opening: at most 10 moves each (20 half-moves) and 12 pieces or more (at most two pieces traded);
 *  - middlegame: everything else.
 * Once a phase is left, we do not go back to it (a game never goes from the endgame back to the middlegame).
 */

import { localizedFields } from "../i18n/labels";

export type GamePhase = "opening" | "middlegame" | "endgame";

export const PHASE_LABELS: Record<GamePhase, string> = localizedFields({
  opening: "Ouverture",
  middlegame: "Milieu de partie",
  endgame: "Finale",
}, ["opening", "middlegame", "endgame"]);

export const PHASE_ORDER: GamePhase[] = ["opening", "middlegame", "endgame"];

const OPENING_MAX_PLY = 20;
const OPENING_MIN_PIECES = 12;
const ENDGAME_MAX_PIECES = 6;

/** Number of queens, rooks, bishops and knights of both sides in a FEN. */
export function countPieces(fen: string): number {
  const placement = fen.split(" ")[0] ?? "";
  let count = 0;
  for (const char of placement) if ("qrbnQRBN".includes(char)) count += 1;
  return count;
}

/** Phase of each move, from the position BEFORE the move. Monotonic: opening → middlegame → endgame. */
export function phasesForMoves(moves: ReadonlyArray<{ fenBefore: string; ply: number }>): GamePhase[] {
  let floor = 0; // minimum index in PHASE_ORDER: we never go backwards
  return moves.map(({ fenBefore, ply }) => {
    const pieces = countPieces(fenBefore);
    let index: number;
    if (pieces <= ENDGAME_MAX_PIECES) index = 2;
    else if (ply <= OPENING_MAX_PLY && pieces >= OPENING_MIN_PIECES) index = 0;
    else index = 1;
    floor = Math.max(floor, index);
    return PHASE_ORDER[floor];
  });
}
