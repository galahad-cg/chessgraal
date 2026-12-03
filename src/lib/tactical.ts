
import { Chess } from "chess.js";
import { legalMoves } from "./legalMoves";
import type { EngineEval, ParsedGame, TacticalMotif } from "./types";
import { PIECE_NAMES, pieceValue } from "./pieceInfo";
import { detectExtraMotifs } from "./tacticalExtra";
import { deflectionMotif } from "./deflection";

const FILES = "abcdefgh";
const RANKS = "12345678";

const SLIDER_RAYS: Record<string, number[][]> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
};

/**
 * Skewer by the piece that has just arrived on `to`: on the same line, a high-value opposing piece (or the king)
 * precedes an opposing piece less valuable by at least a knight. The opposite case is a pin, handled separately.
 */
function detectSkewer(
  position: Chess,
  to: string,
  color: string,
): { front: string; frontName: string; behind: string; behindName: string } | null {
  const mover = position.get(to as never);
  if (!mover || mover.color !== color) return null;
  const rays = SLIDER_RAYS[mover.type];
  if (!rays) return null;

  for (const [df, dr] of rays) {
    let file = to.charCodeAt(0) - 97 + df;
    let rank = Number(to[1]) - 1 + dr;
    let front: { square: string; type: string } | null = null;

    while (file >= 0 && file < 8 && rank >= 0 && rank < 8) {
      const square = `${FILES[file]}${RANKS[rank]}`;
      const piece = position.get(square as never);
      if (piece) {
        if (piece.color === color) break;
        if (!front) {
          front = { square, type: piece.type };
        } else {
          if (
            pieceValue(piece.type) >= 3 &&
            pieceValue(front.type) > pieceValue(piece.type)
          ) {
            return {
              front: front.square,
              frontName: PIECE_NAMES[front.type] ?? "pièce",
              behind: square,
              behindName: PIECE_NAMES[piece.type] ?? "pièce",
            };
          }
          break;
        }
      }
      file += df;
      rank += dr;
    }
  }
  return null;
}

/**
 * Detects simple tactical motifs.
 * These detections are pedagogical hints, not proofs
 * that a combination wins material.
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

    // Discovered check: the move reveals a line of attack towards the opposing
    // king. We check the legal position after the move and distinguish
    // the revealed attack from a simple check given by the moved piece.
    if (!beforeMove.isCheck() && afterMove.isCheck()) {
      const enemyKing = afterMove.board().flat().find(
        (piece) => piece?.type === "k" && piece.color !== move.color,
      );
      if (enemyKing) {
        const checkingPieces = afterMove.attackers(enemyKing.square, move.color);
        const movedSquare = move.uci.slice(2, 4);
        if (checkingPieces.length > 1) {
          motifs.push({ type: "double-check", label: "Double échec", description: `Après ${move.san}, deux pièces donnent échec : seul le roi peut bouger.` });
        } else if (checkingPieces.length > 0 && !checkingPieces.includes(movedSquare as never)) {
          motifs.push({
            type: "discovered-check",
            label: "Échec à la découverte",
            description:
              `Après ${move.san}, le roi adverse est en échec par une ligne révélée ` +
              `par le déplacement de la pièce vers ${movedSquare}. ` +
              "Ce motif crée une contrainte immédiate, mais ne prouve pas à lui seul un gain matériel.",
          });
        }
      }
    }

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

    // Possible fork: the moved piece directly attacks several
    // important targets in the position obtained after the move.
    const to = move.uci.slice(2, 4);
    const forkTargets: Array<{ square: string; name: string }> = [];

    for (const file of FILES) {
      for (const rank of RANKS) {
        const square = `${file}${rank}`;
        const target = afterMove.get(square as never);

        if (!target || target.color === move.color) continue;

        // Pawns are ignored to reduce insignificant alerts.
        if (target.type !== "k" && pieceValue(target.type) < 3) continue;

        const attackers = afterMove.attackers(square as never, move.color);

        // We keep only the targets attacked by the piece that has just
        // arrived on the played move's destination square, and really winnable:
        // king (check), undefended piece or one more valuable than the attacker.
        const forker = afterMove.get(to as never);
        const winnable =
          target.type === "k" ||
          (afterMove.attackers(square as never, target.color).length === 0) ||
          (forker !== undefined && pieceValue(target.type) > pieceValue(forker.type));
        if (attackers.includes(to as never) && winnable) {
          forkTargets.push({
            square,
            name: PIECE_NAMES[target.type] ?? "pièce",
          });
        }
      }
    }

    const hasKingTarget = forkTargets.some((target) => target.name === "roi");
    const hasOtherTarget = forkTargets.some((target) => target.name !== "roi");
    const nonKingTargets = forkTargets.filter(
      (target) => target.name !== "roi",
    );

    // The forking piece must not be capturable without loss: otherwise the opponent removes the fork by capturing it.
    const forkerPiece = afterMove.get(to as never);
    const forkerCaptures = legalMoves(afterMove)
      .filter((candidate) => candidate.to === to && candidate.flags.includes("c"));
    const forkerDefended = afterMove.attackers(to as never, move.color).length > 0;
    const forkerSafe =
      forkerCaptures.length === 0 ||
      (forkerDefended &&
        forkerPiece !== undefined &&
        forkerCaptures.every((candidate) => pieceValue(candidate.piece) > pieceValue(forkerPiece.type)));

    const isFork = forkerSafe && (hasKingTarget
      ? hasOtherTarget
      : nonKingTargets.length >= 2);

    if (isFork) {
      const targetsText = forkTargets
        .map((target) => `${target.name} ${target.square}`)
        .join(" et ");

      motifs.push({
        type: "fork",
        label: "Fourchette possible",
        description:
          `Après ${move.san}, la pièce arrivée en ${to} semble attaquer plusieurs ` +
          `cibles importantes : ${targetsText}. Vérifie les réponses légales et ` +
          "la variante moteur : une attaque simultanée ne garantit pas automatiquement " +
          "un gain de matériel.",
      });
    }


    // Cautious detection of a pin by the piece that has just moved.
    // The attacked piece must shield a more valuable opposing piece
    // or the king, on the same bishop, rook or queen line.
    const movedPiece = afterMove.get(to as never);

    if (
      movedPiece &&
      ["b", "r", "q"].includes(movedPiece.type)
    ) {
      const directions =
        movedPiece.type === "b"
          ? [[1, 1], [1, -1], [-1, 1], [-1, -1]]
          : movedPiece.type === "r"
            ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
            : [
                [1, 1], [1, -1], [-1, 1], [-1, -1],
                [1, 0], [-1, 0], [0, 1], [0, -1],
              ];

      const fileIndex = to.charCodeAt(0) - 97;
      const rankIndex = Number(to[1]) - 1;
      let pinDescription: string | null = null;

      for (const [df, dr] of directions) {
        let file = fileIndex + df;
        let rank = rankIndex + dr;
        let pinned:
          | { square: string; piece: { type: string; color: string } }
          | null = null;

        while (file >= 0 && file < 8 && rank >= 0 && rank < 8) {
          const square = `${FILES[file]}${RANKS[rank]}`;
          const piece = afterMove.get(square as never);

          if (piece) {
            if (!pinned) {
              // An allied piece blocks the line: no pin here.
              if (piece.color === move.color) break;

              pinned = {
                square,
                piece: { type: piece.type, color: piece.color },
              };
            } else {
              // The target behind the pinned piece must belong to it.
              // A « pinned » pawn in front of a non-royal piece is not a real pin: only the absolute pin (king) counts for a pawn.
              if (
                piece.color === pinned.piece.color &&
                (piece.type === "k" ||
                  (pinned.piece.type !== "p" &&
                    pieceValue(piece.type) > pieceValue(pinned.piece.type)))
              ) {
                const pinnedName =
                  PIECE_NAMES[pinned.piece.type] ?? "pièce";
                const targetName =
                  PIECE_NAMES[piece.type] ?? "pièce";

                pinDescription =
                  `La pièce arrivée en ${to} semble clouer le ${pinnedName} ` +
                  `${pinned.square} devant le ${targetName} ${square}. ` +
                  "Vérifie la variante : ce clouage géométrique ne garantit " +
                  "pas à lui seul un gain matériel.";
              }

              break;
            }
          }

          file += df;
          rank += dr;
        }

        if (pinDescription) break;
      }

      if (pinDescription) {
        motifs.push({
          type: "pin",
          label: "Clouage possible",
          description: pinDescription,
        });
      }
    }

    motifs.push(...detectExtraMotifs(move, beforeMove, afterMove));
    const deflection = deflectionMotif(move);
    if (deflection) motifs.push(deflection);

    const skewer = detectSkewer(afterMove, to, move.color);
    if (skewer) {
      motifs.push({
        type: "skewer",
        label: "Enfilade possible",
        description:
          `La pièce arrivée en ${to} vise le ${skewer.frontName} ${skewer.front}, ` +
          `avec le ${skewer.behindName} ${skewer.behind} derrière lui : s'il s'écarte, la pièce de derrière peut être attaquée. ` +
          "Vérifie la variante : une enfilade ne garantit pas à elle seule un gain matériel.",
      });
    }
} catch {
    // An unusual position must not interrupt the PGN analysis.
  }

  return motifs;
}