import { Chess, type Square } from "chess.js";
import { passedPawns } from "./hints";
import { squareRule, takesOpposition } from "./pawnEndings";
import { lucenaBridge, philidorDefence } from "./rookEndings";
import { freesBishop, opensForBishop } from "./minorEndings";
import { phasesForMoves } from "./phases";
import type { ReviewMove } from "./types";
import { L } from "./hints/core";

const fromCentre = (square: string) => Math.max(Math.abs(square.charCodeAt(0) - 100.5), Math.abs(Number(square[1]) - 4.5));

/** The rook that arrived on `to` is behind a passed pawn of its file (its own or the opponent's), with nothing between them. */
function rookBehindPassedPawn(chess: Chess, to: string): Square | null {
  const file = to[0];
  const rank = Number(to[1]);
  for (const side of ["w", "b"] as const) {
    const forward = side === "w" ? 1 : -1;
    const pawn = passedPawns(chess.fen(), side).find((square) => square[0] === file && (Number(square[1]) - rank) * forward > 0);
    if (!pawn) continue;
    const between = Array.from({ length: Math.abs(Number(pawn[1]) - rank) - 1 }, (_, step) => `${file}${rank + (step + 1) * forward}` as Square);
    if (between.every((square) => !chess.get(square))) return pawn;
  }
  return null;
}

type Applied = { san: string; piece: string; from: string; to: string; after: Chess };

function play(fen: string, uci: string): Applied | null {
  try {
    const chess = new Chess(fen);
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { san: move.san, piece: move.piece, from: move.from, to: move.to, after: chess };
  } catch {
    return null;
  }
}

export type EndgamePrincipleId = "passed-pawn" | "tarrasch" | "king-activity" | "opposition" | "square-rule" | "lucena" | "philidor" | "bad-bishop" | "bishop-open";

/** Comme `endgamePrinciple`, texte seul. */
export function endgamePrincipleNote(moves: ReviewMove[], index: number, faulty: boolean): string | null {
  return endgamePrinciple(moves, index, faulty)?.text ?? null;
}

/**
 * Endgame principle neglected by `moves[index]`, named only when the move loses points (`faulty`) and when
 * Stockfish's best move applied it, while the move played does not: pushing a passed pawn, placing the
 * rook behind a passed pawn (Tarrasch rule), activating the king (no queens) and, in a pawn endgame, the opposition and the
 * rule of the square. Moves in English SAN.
 */
export function endgamePrinciple(moves: ReviewMove[], index: number, faulty: boolean): { id: EndgamePrincipleId; text: string } | null {
  const move = moves[index];
  if (!move?.bestUci || !faulty || move.bestUci === move.uci || phasesForMoves(moves.slice(0, index + 1))[index] !== "endgame") return null;
  const best = play(move.fenBefore, move.bestUci);
  const played = play(move.fenBefore, move.uci);
  if (!best || !played) return null;
  const mine = passedPawns(move.fenBefore, move.color);

  // Rule of the square: the best move pushes a pawn that the opposing king no longer catches, or puts its king in the square of an opposing pawn.
  const bestSquare = squareRule(move.fenBefore, move.bestUci);
  if (bestSquare && !squareRule(move.fenBefore, move.uci)) {
    return { id: "square-rule", text: bestSquare.kind === "outrun"
      ? L(`Finale : règle du carré, ${best.san} laissait le roi adverse hors du carré de ton pion passé. Il ne pouvait plus le rattraper.`,
        `Endgame: rule of the square, ${best.san} left the enemy king outside the square of your passed pawn. It could no longer catch it.`)
      : L(`Finale : règle du carré, ${best.san} faisait entrer ton roi dans le carré du pion passé adverse ${bestSquare.pawn}. Il pouvait encore le rattraper.`,
        `Endgame: rule of the square, ${best.san} brought your king into the square of the enemy passed pawn on ${bestSquare.pawn}. It could still catch it.`) };
  }

  // Opposition, in king and pawn endgames.
  if (takesOpposition(move.fenBefore, move.bestUci) && !takesOpposition(move.fenBefore, move.uci)) {
    return { id: "opposition", text: L(`Finale : l'opposition compte, ${best.san} mettait ton roi face au sien, une case entre eux. C'est à lui de jouer, il doit céder le passage.`,
      `Endgame: the opposition matters, ${best.san} put your king facing theirs, one square between them. With them to move, their king has to give way.`) };
  }

  // One-pawn rook endgame: the Lucena bridge (pawn's side), the Philidor defence (lone king's side).
  if (lucenaBridge(move.fenBefore, move.bestUci) && !lucenaBridge(move.fenBefore, move.uci)) {
    return { id: "lucena", text: L(`Finale de tours : position de Lucena, ${best.san} construisait un pont avec la tour sur la 4e rangée. Le roi sort alors à l'abri des échecs.`,
      `Rook endgame: Lucena position, ${best.san} built a bridge with the rook on the fourth rank. The king then comes out, sheltered from checks.`) };
  }
  if (philidorDefence(move.fenBefore, move.bestUci) && !philidorDefence(move.fenBefore, move.uci)) {
    return { id: "philidor", text: L(`Finale de tours : défense de Philidor, ${best.san} plaçait ta tour sur ta 3e rangée. Le roi adverse ne pouvait plus avancer.`,
      `Rook endgame: Philidor defence, ${best.san} put your rook on your third rank. The enemy king could no longer advance.`) };
  }

  // A passed pawn weighs heavily in an endgame: the best move pushed it.
  const pushes = (applied: Applied) => applied.piece === "p" && mine.includes(applied.from as Square);
  if (pushes(best) && !pushes(played)) return { id: "passed-pawn", text: L(`Finale : un pion passé pèse lourd, ${best.san} poussait ton pion ${best.from}. Plus il avance, plus il gêne l'adversaire.`,
    `Endgame: a passed pawn weighs heavily, ${best.san} pushed your ${best.from} pawn. The further it goes, the more it ties your opponent down.`) };

  // Tarrasch rule.
  const behind = (applied: Applied) => (applied.piece === "r" ? rookBehindPassedPawn(applied.after, applied.to) : null);
  const pawn = behind(best);
  if (pawn && !behind(played)) {
    const whose = mine.includes(pawn) ? L("ton pion passé", "your passed pawn") : L("le pion passé adverse", "the enemy passed pawn");
    return { id: "tarrasch", text: L(`Finale : la tour se place derrière les pions passés (règle de Tarrasch), ${best.san} la mettait derrière ${whose} ${pawn}. Derrière un pion passé, la tour garde toute sa portée.`,
      `Endgame: rooks belong behind passed pawns (Tarrasch rule), ${best.san} put yours behind ${whose} on ${pawn}. Behind a passed pawn, a rook keeps its full range.`) };
  }

  // Bishop against knight: pawns off the bishop's colour, open play.
  if (freesBishop(move.fenBefore, move.bestUci) && !freesBishop(move.fenBefore, move.uci)) {
    return { id: "bad-bishop", text: L(`Finale fou contre cavalier : tes pions sur la couleur du fou le gênent, ${best.san} en faisait changer un de couleur. Le fou retrouve de l'air.`,
      `Bishop against knight endgame: your pawns on the bishop's colour get in its way, ${best.san} moved one of them off it. The bishop breathes again.`) };
  }
  if (opensForBishop(move.fenBefore, move.bestUci) && !opensForBishop(move.fenBefore, move.uci)) {
    return { id: "bishop-open", text: L(`Finale fou contre cavalier : le jeu ouvert avantage le fou, ${best.san} ouvrait la position. Le fou voit loin, le cavalier avance case par case.`,
      `Bishop against knight endgame: open play favours the bishop, ${best.san} opened the position. The bishop sees far, the knight advances square by square.`) };
  }

  // King activity, only without queens: with them, a king that advances exposes itself.
  const queens = new Chess(move.fenBefore).board().flat().some((square) => square?.type === "q");
  const centralises = (applied: Applied) => applied.piece === "k" && fromCentre(applied.to) < fromCentre(applied.from);
  if (!queens && centralises(best) && !centralises(played)) return { id: "king-activity", text: L(`Finale : sans dames, le roi peut s'activer, ${best.san} le rapprochait du centre. Moins exposé, il aide tes pions.`,
      `Endgame: without queens the king can become active, ${best.san} brought it closer to the centre. Less exposed, it supports your pawns.`) };
  return null;
}
