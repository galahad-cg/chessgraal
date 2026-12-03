import { Chess, type Square } from "chess.js";
import { tr } from "../i18n";
import { phasesForMoves } from "./phases";
import type { ReviewMove } from "./types";

/** Minor pieces still on their starting square, per side. */
const MINOR_HOMES: Record<"w" | "b", { square: Square; type: "n" | "b" }[]> = {
  w: [{ square: "b1", type: "n" }, { square: "g1", type: "n" }, { square: "c1", type: "b" }, { square: "f1", type: "b" }],
  b: [{ square: "b8", type: "n" }, { square: "g8", type: "n" }, { square: "c8", type: "b" }, { square: "f8", type: "b" }],
};

const isCastling = (chess: Chess, uci: string | undefined) => {
  if (!uci) return false;
  const piece = chess.get(uci.slice(0, 2) as Square);
  return piece?.type === "k" && Math.abs(uci.charCodeAt(0) - uci.charCodeAt(2)) === 2;
};

export type OpeningPrincipleId = "castle" | "early-queen" | "tempo";

/** Comme `openingPrinciple`, texte seul. */
export function openingPrincipleNote(moves: ReviewMove[], index: number, faulty: boolean): string | null {
  return openingPrinciple(moves, index, faulty)?.text ?? null;
}

/**
 * Opening principle broken by `moves[index]`, named only when the move loses points (`faulty`, according to
 * Stockfish's verdict) and the position confirms it: castling was the best move, the queen is driven away by the
 * reply, or an already developed piece moves again while minor pieces are waiting. Moves in English SAN. `moves` may
 * contain only the player's moves: the piece moved again is judged on its own moves.
 */
export function openingPrinciple(moves: ReviewMove[], index: number, faulty: boolean): { id: OpeningPrincipleId; text: string } | null {
  const move = moves[index];
  if (!move || !faulty || phasesForMoves(moves.slice(0, index + 1))[index] !== "opening") return null;
  try {
    const before = new Chess(move.fenBefore);
    const piece = before.get(move.uci.slice(0, 2) as Square);
    if (!piece) return null;
    const color = move.color;
    const opponent = color === "w" ? "b" : "w";

    // Castling was the best move and the king stays in the centre.
    if (isCastling(before, move.bestUci) && !isCastling(before, move.uci)) {
      const side = tr(move.bestUci![2] === "g" ? "principle.castleShort" : "principle.castleLong");
      return { id: "castle", text: tr("principle.castle", { side }) };
    }

    // Premature queen sortie: the engine's reply drives it away with a minor piece or a pawn.
    if (piece.type === "q" && move.refutationUci) {
      const after = new Chess(move.fenAfter);
      const hunter = after.get(move.refutationUci.slice(0, 2) as Square);
      const reply = hunter && ["p", "n", "b"].includes(hunter.type) && move.refutationUci.slice(2, 4) !== move.uci.slice(2, 4) ? after.move({ from: move.refutationUci.slice(0, 2), to: move.refutationUci.slice(2, 4), promotion: move.refutationUci[4] }) : null;
      if (reply && after.get(move.uci.slice(2, 4) as Square)?.type === "q" && after.attackers(move.uci.slice(2, 4) as Square, opponent).includes(reply.to)) {
        return { id: "early-queen", text: tr("principle.earlyQueen", { san: reply.san }) };
      }
    }

    // Loss of time: an already developed piece moves again, without being forced to, while minor pieces have not moved.
    if ((piece.type === "n" || piece.type === "b") && !move.san.includes("x") && !before.isAttacked(move.uci.slice(0, 2) as Square, opponent)) {
      const from = move.uci.slice(0, 2);
      const earlier = moves.slice(0, index).reverse().find((previous) => previous.uci.slice(0, 2) === from || previous.uci.slice(2, 4) === from);
      const waiting = MINOR_HOMES[color].filter(({ square, type }) => square !== from && before.get(square)?.type === type && before.get(square)?.color === color);
      if (earlier?.color === color && earlier.uci.slice(2, 4) === from && waiting.length) {
        const names = waiting.map(({ square, type }) => tr("principle.home", { piece: tr(type === "n" ? "principle.piece.n" : "principle.piece.b"), square }));
        const listed = names.length > 1 ? tr("principle.waitingMany", { names: names.slice(0, -1).join(", "), last: names[names.length - 1] }) : tr("principle.waitingOne", { name: names[0] });
        return { id: "tempo", text: tr("principle.tempo", { piece: tr(piece.type === "n" ? "principle.piece.n" : "principle.piece.b"), waiting: listed }) };
      }
    }
  } catch {
    // Unreadable position: no principle to name.
  }
  return null;
}
