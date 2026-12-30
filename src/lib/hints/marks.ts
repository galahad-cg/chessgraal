/** Threat markers on the board (arrows, targeted pieces, capture balance). */
import { Chess, type Move } from "chess.js";
import { findDiscoveredAttack } from "../tacticalExtra";
import { cheapestRecapture, legalCaptureTargets, parseUci, PIECE_VALUES } from "./core";
import { describeThreatFindings, describeThreats } from "./rejected";
import { captureReason } from "./reply";

/**
 * Explains the opponent's best reply after the tried move (position `candidateFen`, opponent on the move):
 * move in algebraic notation, captured piece, check or mate.
 */
/** Square threatened by the opponent's reply (`from` = square of the threatening piece), to display it on the board. */
export type ThreatMark = { square: string; from: string; /** Target of a fork: true if the piece is not defended. */ loose?: boolean; /** Pinned/skewered line: "pin" = pinned piece or piece to move away, "anchor" = targeted piece behind. */ kind?: "pin" | "anchor" };

/** Arrow (uci) of the line a played move opens for another piece of its side: discovered check first, otherwise discovered attack that really threatens something. */
function discoveredArrow(before: Chess, after: Chess, move: Move): string | null {
  const victim = move.color === "w" ? "b" : "w";
  const king = after.findPiece({ type: "k", color: victim })[0];
  const checker = king && after.attackers(king, move.color).find((square) => square !== move.to);
  if (checker) return `${checker}${king}`;
  const found = findDiscoveredAttack(move.color, move.from, move.to, before, after);
  if (!found) return null;
  // A pinned piece cannot carry out its threat, and one that is lost on its square has no time to.
  if (legalCaptureTargets(after, found.slider, move.color)?.has(found.target) === false) return null;
  const recapture = cheapestRecapture(after, found.slider, victim);
  const lost = recapture !== null && (recapture < PIECE_VALUES[found.sliderType as keyof typeof PIECE_VALUES] || !after.attackers(found.slider, move.color).length);
  return lost ? null : `${found.slider}${found.target}`;
}

/**
 * Arrows (uci) of the threats a played move creates: from its arrival square towards the opposing pieces it attacks that are not protected
 * or are more valuable than it (two at most), then from the piece whose line it opens.
 */
export function playedThreatArrows(fenBefore: string, uci: string): string[] {
  const parts = parseUci(uci);
  if (!parts) return [];
  try {
    const chess = new Chess(fenBefore);
    const move = chess.move(parts);
    if (!move || chess.isCheckmate()) return [];
    const marks: ThreatMark[] = [];
    describeThreatFindings(chess, move.to, move.color, marks);
    const direct = [...new Set(marks.filter((mark) => !mark.kind && mark.from === move.to).map((mark) => `${move.to}${mark.square}`))].slice(0, 2);
    const discovered = discoveredArrow(new Chess(fenBefore), chess, move);
    return discovered ? [...direct, discovered] : direct;
  } catch {
    return [];
  }
}

/** Squares targeted by the opponent's reply (fork, pin, skewer, check); empty if nothing notable. */
export function replyThreatMarks(candidateFen: string, replyUci: string): ThreatMark[] {
  const parts = parseUci(replyUci);
  if (!parts) return [];
  const chess = new Chess(candidateFen);
  try {
    const move = chess.move(parts);
    if (!move || chess.isCheckmate()) return [];
    let marks: ThreatMark[] = [];
    describeThreats(chess, move.to, move.color, marks);
    // Fork: markers only if at least 2 targets (undefended or more valuable than the attacker, king in check included).
    const forkTargets = new Set(marks.filter((mark) => !mark.kind).map((mark) => mark.square));
    if (forkTargets.size < 2) marks = marks.filter((mark) => mark.kind);
    // A threat on a single piece does not need a marker: the red arrow is enough.
    // Pinned defender: the capture is only possible because the knight (or other) cannot recapture.
    const pinMarks = move.captured && !move.isEnPassant() ? captureReason(new Chess(candidateFen), move.to, move.color, move.from)?.marks ?? [] : [];
    marks.push(...pinMarks);
    if (new Set(marks.map((mark) => mark.square)).size < 2) return [];
    return marks.filter((mark, i) => marks.findIndex((other) => other.square === mark.square && other.from === mark.from) === i);
  } catch {
    return [];
  }
}

/** Attackers / defenders balance of the piece taken by the opponent's reply, when it falls for lack of sufficient defence. */
export function captureBalance(candidateFen: string, replyUci: string): { square: string; attackers: number; defenders: number; cut: string[]; attackerSquares: string[]; defenderSquares: string[] } | null {
  const parts = parseUci(replyUci);
  if (!parts) return null;
  try {
    const before = new Chess(candidateFen);
    const move = new Chess(candidateFen).move(parts);
    if (!move?.captured || move.isEnPassant()) return null;
    const reason = captureReason(before, move.to, move.color, move.from);
    return reason && { square: move.to, attackers: reason.attackers, defenders: reason.defenders, cut: reason.cut, attackerSquares: reason.attackerSquares.filter((from) => from !== parts.from), defenderSquares: reason.defenderSquares };
  } catch {
    return null;
  }
}

/** Can this capture be recaptured without loss? The exchange is then not over, and nothing is lost yet. */
export const exchangeOpen = (move: Move) => Boolean(move.captured) && PIECE_VALUES[move.piece] >= PIECE_VALUES[move.captured!] && new Chess(move.after).moves({ verbose: true }).some((reply) => reply.to === move.to);
