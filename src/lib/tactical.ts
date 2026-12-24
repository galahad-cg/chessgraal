
import { Chess } from "chess.js";
import { legalMoves } from "./legalMoves";
import type { EngineEval, ParsedGame, TacticalMotif } from "./types";
import { PIECE_NAMES, pieceValue } from "./pieceInfo";

/**
 * What the move played did wrong at first sight, saved with the analysis: a missed mate in one, a piece left en prise.
 * The tactics themselves are read later, with the rules of the exercises (`exerciseThemes`, `countPlayedTactics`).
 */
export function detectTacticalMotifs(
  move: ParsedGame["moves"][number],
  before: EngineEval,
): TacticalMotif[] {
  const motifs: TacticalMotif[] = [];

  // Missed mate in one: Stockfish announces mate-in-1 for the side to move,
  // but the move actually played does not end the game with checkmate.
  if (before.mate === 1) {
    try {
      const position = new Chess(move.fenBefore);
      const played = position.move({
        from: move.uci.slice(0, 2) as never,
        to: move.uci.slice(2, 4) as never,
        promotion: move.uci[4],
      });

      if (played && !position.isCheckmate()) {
        motifs.push({
          type: "missed-mate",
          label: "Mat en un coup manqué",
          description:
            "Stockfish indique un mat en un coup dans la position précédente, " +
            "mais le coup joué ne termine pas la partie par échec et mat. " +
            "Reviens à la position et vérifie la solution proposée par le moteur.",
        });
      }
    } catch {
      // A tactical detection must not interrupt the PGN analysis.
    }
  }

  try {
    const beforeMove = new Chess(move.fenBefore);
    const afterMove = new Chess(move.fenAfter);

    // Piece potentially left en prise: a legal opposing capture
    // exists and no immediate legal recapture is found.
    const opponentCaptures = legalMoves(afterMove)
      .filter((candidate) => candidate.flags.includes("c"));

    // Material taken by the move itself: an equal-value exchange (Rxd1+ Rxd1) is not a piece left en prise.
    const takenByMove = move.san.includes("x")
      ? beforeMove.get(move.uci.slice(2, 4) as never)?.type ?? "p"
      : null;

    for (const capture of opponentCaptures) {
      const target = afterMove.get(capture.to);

      if (
        !target ||
        target.color !== move.color ||
        target.type === "p" ||
        target.type === "k" ||
        pieceValue(target.type) < 3
      ) {
        continue;
      }

      if (takenByMove && pieceValue(takenByMove) >= pieceValue(target.type)) continue;

      const afterCapture = new Chess(move.fenAfter);
      const captured = afterCapture.move({
        from: capture.from,
        to: capture.to,
        promotion: capture.promotion,
      });

      if (!captured) continue;

      const canRecapture = legalMoves(afterCapture)
        .some(
          (reply) =>
            reply.to === capture.to && reply.flags.includes("c"),
        );

      if (!canRecapture) {
        const name = PIECE_NAMES[target.type] ?? "pièce";

        motifs.push({
          type: "hanging-piece",
          label: "Pièce potentiellement laissée en prise",
          description:
            `Après ${move.san}, ton ${name} ${capture.to} peut être capturé ` +
            "par un coup légal et aucune reprise légale immédiate n'a été trouvée. " +
            "Vérifie la variante complète et les compensations tactiques avant " +
            "de conclure que la pièce est perdue.",
        });

        break;
      }
    }
  } catch {
    // An unusual position must not interrupt the PGN analysis.
  }

  return motifs;
}