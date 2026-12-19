import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import { L } from "./hints/core";

type Side = { pieces: PieceSymbol[]; pawns: Square[]; bishops: Square[] };

const squareColour = (square: Square) => (square.charCodeAt(0) - 97 + Number(square[1])) % 2;
const rookPawn = (square: Square) => square[0] === "a" || square[0] === "h";
/** Rank of a pawn counted from its own side: 7 = one step from promotion. */
const relativeRank = (square: Square, colour: Color) => (colour === "w" ? Number(square[1]) : 9 - Number(square[1]));

function side(position: Chess, colour: Color): Side {
  const found: Side = { pieces: [], pawns: [], bishops: [] };
  for (const row of position.board()) for (const cell of row) {
    if (!cell || cell.color !== colour || cell.type === "k") continue;
    if (cell.type === "p") found.pawns.push(cell.square);
    else found.pieces.push(cell.type);
    if (cell.type === "b") found.bishops.push(cell.square);
  }
  return found;
}

/** Lucena: the pawn on its seventh rank, its king on the promotion square. */
const lucena = (position: Chess, pawn: Square, colour: Color) => {
  const promotion = `${pawn[0]}${colour === "w" ? 8 : 1}` as Square;
  const king = position.get(promotion);
  return relativeRank(pawn, colour) === 7 && king?.type === "k" && king.color === colour;
};

const only = (team: Side, pieces: string, pawns: number) => [...team.pieces].sort().join("") === pieces && team.pawns.length === pawns;

/**
 * The plan of a fundamental endgame in one sentence, for the player to move in `fen`: what to aim for in the material on the board,
 * not the move to play. Null when no established plan fits (the coach then says nothing more).
 */
export function endgamePlan(fen: string, goal: "win" | "draw"): string | null {
  let position: Chess;
  try {
    position = new Chess(fen);
  } catch {
    return null;
  }
  const me = position.turn();
  const them: Color = me === "w" ? "b" : "w";
  const mine = side(position, me);
  const theirs = side(position, them);

  if (goal === "win") {
    if (only(theirs, "", 0)) {
      if (mine.pieces.includes("q")) return L("Dame contre roi seul : repousse le roi vers un bord, puis amène ton roi pour mater. Gare au pat.", "Queen against a lone king: drive the king to an edge, then bring your king for the mate. Beware of stalemate.");
      if (mine.pieces.includes("r")) return L("Tour contre roi seul : coupe le roi rangée après rangée, ton roi en appui, jusqu’au mat sur le bord.", "Rook against a lone king: cut the king off rank by rank, your king in support, until mate on the edge.");
      if (only(mine, "bn", 0)) return L("Fou et cavalier : pousse le roi vers un coin de la couleur de ton fou, le seul où le mat existe.", "Bishop and knight: drive the king into a corner of your bishop’s colour, the only one where mate exists.");
      if (only(mine, "n", 1)) return L("Cavalier et pion : garde ton pion protégé et amène ton roi devant lui.", "Knight and pawn: keep your pawn protected and bring your king in front of it.");
      if (only(mine, "", 1)) return relativeRank(mine.pawns[0], me) >= 7
        ? L("Pion en 7e : fais-le aller à dame sans laisser le roi adverse pat.", "Pawn on the seventh: take it to promotion without stalemating the enemy king.")
        : L("Roi et pion : ton roi passe devant le pion, prends l’opposition et gagne les cases clés avant de pousser.", "King and pawn: your king goes in front of the pawn, takes the opposition and wins the key squares before pushing.");
    }
    if (only(mine, "q", 0) && only(theirs, "", 1)) return L("Dame contre pion : approche par des échecs pour forcer le roi devant son pion, puis rapproche ton roi.", "Queen against a pawn: come closer with checks to force the king in front of its pawn, then bring your king nearer.");
    if (only(mine, "r", 0) && only(theirs, "", 1)) return L("Tour contre pion : arrête le pion avec la tour et rapproche ton roi. Chaque échec fait gagner un temps.", "Rook against a pawn: stop the pawn with the rook and bring your king nearer. Each check gains a tempo.");
    if (only(mine, "r", 1) && only(theirs, "r", 0)) return lucena(position, mine.pawns[0], me)
      ? L("Position de Lucena : construis le pont, la tour sur la 4e rangée pour abriter ton roi des échecs.", "Lucena position: build the bridge, the rook on the fourth rank to shelter your king from checks.")
      : L("Tour et pion contre tour : coupe le roi adverse avec ta tour, puis avance roi et pion ensemble.", "Rook and pawn against rook: cut the enemy king off with your rook, then advance king and pawn together.");
    if (only(mine, "", 1) && only(theirs, "", 1)) return L("Course de pions : compte les coups jusqu’à dame. Un roi dans le carré du pion le rattrape.", "Pawn race: count the moves to promotion. A king inside the pawn’s square catches it.");
    return null;
  }

  if (only(mine, "", 0) && only(theirs, "", 1)) return rookPawn(theirs.pawns[0])
    ? L("Pion de tour : le coin devant le pion suffit à ton roi pour annuler.", "Rook pawn: the corner in front of the pawn is enough for your king to draw.")
    : L("Roi contre pion : entre dans le carré du pion, reste devant lui et reprends l’opposition quand son roi avance.", "King against a pawn: get inside the pawn’s square, stay in front of it and take the opposition back when their king advances.");
  if (only(mine, "r", 0) && only(theirs, "r", 1)) return rookPawn(theirs.pawns[0])
    ? L("Pion de tour : la nulle est souvent à portée. Garde ta tour active, elle donne des échecs de loin.", "Rook pawn: the draw is often within reach. Keep your rook active, it checks from afar.")
    : L("Défense Philidor : ta tour barre la 6e rangée, puis donne les échecs par derrière dès que le pion avance.", "Philidor defence: your rook holds the sixth rank, then checks from behind as soon as the pawn advances.");
  if (only(mine, "b", 0) && only(theirs, "r", 0)) return L("Tour contre fou : ton roi va dans le coin que ton fou ne contrôle pas, le fou reste près de lui.", "Rook against bishop: your king goes to the corner your bishop does not control, the bishop stays close to it.");
  if (only(mine, "n", 0) && only(theirs, "r", 0)) return L("Tour contre cavalier : garde le cavalier tout près de ton roi, loin des bords.", "Rook against knight: keep the knight right next to your king, away from the edges.");
  if (only(mine, "b", 0) && only(theirs, "b", 1) && squareColour(mine.bishops[0]) !== squareColour(theirs.bishops[0])) return L("Fous de couleurs opposées : bloque le pion sur une case de la couleur de ton fou, ton roi devant lui.", "Opposite-coloured bishops: blockade the pawn on a square of your bishop’s colour, your king in front of it.");
  if (only(mine, "", 0) && only(theirs, "b", 1) && rookPawn(theirs.pawns[0])) return L("Fou et pion de tour : ton roi rejoint le coin de promotion, que le fou ne contrôle pas.", "Bishop and rook pawn: your king reaches the promotion corner, which the bishop does not control.");
  if (only(mine, "", 1) && only(theirs, "q", 0)) return L("Pion de tour ou de fou en 7e contre la dame : avance ton pion, le pat te sauve quand ton roi est au coin.", "Rook or bishop pawn on the seventh against the queen: push your pawn, stalemate saves you when your king is in the corner.");
  return null;
}
