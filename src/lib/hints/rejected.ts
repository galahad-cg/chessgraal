/** Explanation of a refused move. */
import { Chess, type Square } from "chess.js";
import { cheapestRecapture, definite, describePiece, feminine, finding, type Finding, inFrench, isDefended, KING_WEIGHT, L, legalCaptureTargets, materialOf, PIECE_NAMES, PIECE_POSSESSIVES, PIECE_VALUES, piecesAlongRay, SLIDER_DIRECTIONS, SQUARES } from "./core";
import { type ThreatMark } from "./marks";
import { legalMoves } from "../legalMoves";

/**
 * Threats created by the piece that has just arrived on `square` (other side to move): fork or simple threat
 * (pins respected for the attacker as for the defenders), pin, skewer and discovered check.
 */
/** Weight of a tactical finding in points: the biggest piece named, plus a bonus for a fork or a pin. A foiled plan counts a little less than a real threat of the same size. */
export function findingWeight(text: string): number {
  const values: Record<string, number> = { pion: 1, cavalier: 3, fou: 3, tour: 5, dame: 9, roi: 6, pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 6 };
  const body = text.replace(/fourchette (?:du|de la) [a-zé]+/gi, "fourchette").replace(/fork by the [a-z]+/gi, "fork");
  const biggest = Math.max(0, ...[...body.matchAll(/\b(pion|cavalier|fou|tour|dame|roi|pawn|knight|bishop|rook|queen|king)\b/g)].map((match) => values[match[1]]));
  const bonus = /fourchette|clouage|cloué|s’écarter|\bfork\b|\bpinned\b|move away/.test(body) ? 2 : 0;
  return biggest + bonus;
}

/** Stable sort by decreasing weight. */
export function rankFindings(findings: Finding[]): Finding[] {
  return findings.map((item, index) => ({ item, index })).sort((x, y) => (y.item.weight === x.item.weight ? x.index - y.index : y.item.weight - x.item.weight)).map(({ item }) => item);
}

export function describeThreats(chess: Chess, square: Square, attackerColor: "w" | "b", marks?: ThreatMark[]): string[] {
  return describeThreatFindings(chess, square, attackerColor, marks).map((item) => item.text);
}

/**
 * A pawn pinned to its king is only worth announcing if the pin pays: the pawn itself falls (more attackers than defenders),
 * it could take a piece but cannot any more, or it was guarding a piece that the pinner's side now attacks. Otherwise the pin is incidental (a queen on the diagonal of an f7 pawn defended twice).
 */
function pinnedPawnPays(chess: Chess, pawn: Square, victimColor: "w" | "b"): boolean {
  const attackerColor = victimColor === "w" ? "b" : "w";
  if (chess.attackers(pawn, attackerColor).length > chess.attackers(pawn, victimColor).length) return true;
  const rank = Number(pawn[1]) + (victimColor === "w" ? 1 : -1);
  return [-1, 1].some((side) => {
    const file = String.fromCharCode(pawn.charCodeAt(0) + side);
    if (file < "a" || file > "h") return false;
    const guarded = `${file}${rank}` as Square;
    const piece = chess.get(guarded);
    if (piece && piece.color === attackerColor && piece.type !== "k") return true;
    if (!piece || piece.color !== victimColor || piece.type === "k" || piece.type === "p") return false;
    const cheapest = cheapestRecapture(chess, guarded, attackerColor);
    return cheapest !== null && (!isDefended(chess, guarded, victimColor, pawn) || PIECE_VALUES[piece.type] > cheapest);
  });
}

/** “, cloué par la tour b6” (“, pinned by the rook b6”) if the piece on `square` can no longer move without exposing its king, which explains why the threat is serious. A piece sliding along the pin line, on the other hand, can still take the pinner. */
export function pinNote(chess: Chess, square: Square, color: "w" | "b", attacker: Square): string {
  const piece = chess.get(square);
  const king = chess.findPiece({ type: "k", color: color })[0];
  if (!piece || piece.type === "p" || !king) return "";
  for (const direction of SLIDER_DIRECTIONS.q) {
    const [pinned, pinner] = piecesAlongRay(chess, king, direction);
    if (pinned?.square !== square || !pinner || pinner.color === color || pinner.square === attacker) continue;
    const line = direction[0] && direction[1] ? "b" : "r";
    if (pinner.type !== "q" && pinner.type !== line) continue;
    if (piece.type === "q" || piece.type === line) return "";
    return L(`, cloué${feminine(piece.type)} par ${definite(pinner.type)} ${PIECE_NAMES[pinner.type]} ${pinner.square}`, `, pinned by the ${PIECE_NAMES[pinner.type]} ${pinner.square}`);
  }
  return "";
}

/** Same analysis as describeThreats, but each sentence carries its weight computed on the position (value of the target, fork or pin bonus). */
export function describeThreatFindings(chess: Chess, square: Square, attackerColor: "w" | "b", marks?: ThreatMark[]): Finding[] {
  const attacker = chess.get(square);
  if (!attacker) return [];
  const victimColor = attackerColor === "w" ? "b" : "w";
  const phrases: Finding[] = [];
  const targetValues: number[] = [];
  // Only a check given by the piece itself counts in the fork; a discovered check is reported separately.
  const kingSquare = chess.findPiece({ type: "k", color: victimColor })[0];
  const givesCheck = chess.isCheck() && Boolean(kingSquare && chess.attackers(kingSquare, attackerColor).includes(square));

  // Fork / threat: targets that the attacker can really capture and that are worth it.
  const capturable = legalCaptureTargets(chess, square, attackerColor);
  const targets: string[] = [];
  const targetSquares: Square[] = [];
  const recapture = cheapestRecapture(chess, square, victimColor);
  // A piece that can be taken with a less valuable one (e.g. a pawn) only provokes an exchange; without a defender, it is lost.
  const refuted = recapture !== null && (recapture < PIECE_VALUES[attacker.type] || !chess.attackers(square, attackerColor).length);
  for (const target of SQUARES) {
    const piece = chess.get(target);
    if (!piece || piece.color !== victimColor || piece.type === "k") continue;
    const attacked = capturable ? capturable.has(target) : chess.attackers(target, attackerColor).includes(square);
    if (!attacked) continue;
    // A refuted attacker (taken by a cheaper piece or with no defender) never reaches the lines below: no need to look at the defence.
    if (refuted) continue;
    // The attacker leaves its square when capturing: it no longer prevents the recapture, even by the king.
    const loose = !isDefended(chess, target, victimColor, square);
    if (loose || PIECE_VALUES[piece.type] > PIECE_VALUES[attacker.type]) {
      targets.push(describePiece(piece.type, target));
      targetSquares.push(target);
      targetValues.push(PIECE_VALUES[piece.type]);
      // A pawn does not make a fork: no marker on it.
      if (piece.type !== "p") marks?.push({ square: target, from: square, loose });
    }
  }
  if (givesCheck) {
    const king = chess.findPiece({ type: "k", color: victimColor })[0];
    if (king && chess.attackers(king, attackerColor).includes(square)) marks?.push({ square: king, from: square });
  }
  // A fork attacks two pieces (the king counts, not the pawns): one more pawn does not make one.
  const pieceTargets = targetSquares.map((target, i) => ({ target, text: targets[i], value: targetValues[i] })).filter(({ target }) => chess.get(target)?.type !== "p");
  // A piece worth no more than the attacker and able to take it is not forked: it trades itself.
  const takers = new Set<Square>(chess.turn() === victimColor ? legalMoves(chess).filter((move) => move.to === square).map((move) => move.from as Square) : chess.attackers(square, victimColor));
  const forked = pieceTargets.filter(({ target, value }) => value > PIECE_VALUES[attacker.type] || !takers.has(target));
  if (forked.length + (givesCheck ? 1 : 0) >= 2) {
    const list = givesCheck ? [L("ton roi", "your king"), ...forked.map(({ text }) => text)] : forked.map(({ text }) => text);
    const and = L(" et ", " and ");
    const victims = list.length > 2 ? `${list.slice(0, -1).join(", ")}${and}${list[list.length - 1]}` : list.join(and);
    const fork = L(`fourchette ${feminine(attacker.type) ? "de la" : "du"} ${PIECE_NAMES[attacker.type]}, qui attaque ${victims}`, `fork by the ${PIECE_NAMES[attacker.type]}, attacking ${victims}`);
    phrases.push(finding("tactic", fork, Math.max(...forked.map(({ value }) => value), givesCheck ? KING_WEIGHT : 0) + 2));
  } else if (targets.length >= 1) {
    // A single targeted piece (extra pawns do not count), or pawns alone.
    const shown = pieceTargets.length ? pieceTargets : targetSquares.map((target, i) => ({ target, text: targets[i], value: targetValues[i] }));
    // The check and a pawn do not make a fork: “threatens your king and your pawn a4”.
    const names = [...(givesCheck ? [L("ton roi", "your king")] : []), ...shown.map(({ text }) => text)].join(L(" et ", " and "));
    phrases.push(finding("tactic", `${L("menace", "threatens")} ${names}${shown.length === 1 && !givesCheck ? pinNote(chess, shown[0].target, victimColor, square) : ""}`, Math.max(...shown.map(({ value }) => value), givesCheck ? KING_WEIGHT : 0)));
  }

  // Pin and skewer along the lines of the rook, bishop or queen.
  // If the attacker can be taken by a less valuable piece, the pin or skewer has no time to play out.
  if (!refuted && (attacker.type === "r" || attacker.type === "b" || attacker.type === "q")) {
    for (const direction of SLIDER_DIRECTIONS[attacker.type]) {
      const [front, behind] = piecesAlongRay(chess, square, direction);
      if (!front || !behind || front.color !== victimColor || behind.color !== victimColor) continue;
      // A pawn pinned on its file can still advance, and blocked with nothing to take it would not move any more: it is not a pin.
      if (front.type === "p" && front.square[0] === square[0]) {
        const rank = Number(front.square[1]) + (front.color === "w" ? 1 : -1);
        const prey = [-1, 1].some((side) => {
          const file = String.fromCharCode(front.square.charCodeAt(0) + side);
          return file >= "a" && file <= "h" && chess.get(`${file}${rank}` as Square)?.color === attackerColor;
        });
        if (!chess.get(`${front.square[0]}${rank}` as Square) || !prey) continue;
      }
      const frontValue = PIECE_VALUES[front.type];
      const behindValue = PIECE_VALUES[behind.type];
      // Computed only when a branch below reads them (each one is a position copy and a move generation).
      const frontDefended = () => isDefended(chess, front.square, victimColor);
      // The front piece no longer defends the one behind once moved aside.
      const behindDefended = () => isDefended(chess, behind.square, victimColor, front.square);
      const lineMark = () => marks?.push({ square: front.square, from: square, kind: "pin" }, { square: behind.square, from: front.square, kind: "anchor" });
      if (front.type === "p" && behind.type === "k" && !pinnedPawnPays(chess, front.square, victimColor)) continue;
      if (front.type !== "k" && behind.type === "k") {
        lineMark();
        phrases.push(finding("tactic", L(`${describePiece(front.type, front.square)} est cloué${feminine(front.type)} contre ton roi`, `${describePiece(front.type, front.square)} is pinned to your king`), frontValue + 2));
      } else if (front.type !== "k" && front.type !== "p" && behindValue > frontValue && (!frontDefended() || frontValue > PIECE_VALUES[attacker.type])) {
        lineMark();
        phrases.push(finding("tactic", L(`${describePiece(front.type, front.square)} est cloué${feminine(front.type)} devant ${describePiece(behind.type, behind.square)}`, `${describePiece(front.type, front.square)} is pinned in front of ${describePiece(behind.type, behind.square)}`), behindValue + 2));
      // In check, the opponent must first parry: the front piece has no time to move aside, unless it is the king.
      } else if ((front.type === "k" || !chess.isCheck()) && frontValue > behindValue && behind.type !== "k" && (front.type === "k" || !frontDefended() || frontValue > PIECE_VALUES[attacker.type]) && (!behindDefended() || behindValue > PIECE_VALUES[attacker.type])) {
        lineMark();
        const canTake = front.type !== "k" && chess.attackers(square, victimColor).includes(front.square);
        const skewer = L(
          `${describePiece(front.type, front.square)} doit ${canTake ? "prendre ou " : ""}s’écarter et laisser ${describePiece(behind.type, behind.square)} attaqué${feminine(behind.type)} (enfilade)`,
          `${describePiece(front.type, front.square)} must ${canTake ? "capture or " : ""}move away and leave ${describePiece(behind.type, behind.square)} attacked (skewer)`,
        );
        phrases.push(finding("tactic", skewer, behindValue + 2));
      }
    }
  }

  // Two pieces give check, or a piece other than the one that has just played: discovered attack.
  if (chess.isCheck()) {
    const king = chess.findPiece({ type: "k", color: victimColor })[0];
    const checkers = king ? chess.attackers(king, attackerColor) : [];
    if (checkers.length > 1) phrases.push(finding("tactic", L("double échec : seul le roi peut bouger", "double check: only the king can move"), KING_WEIGHT + 2));
    else if (king && !checkers.includes(square)) phrases.push(finding("tactic", L("échec à la découverte", "discovered check"), KING_WEIGHT + 2));
  }
  return phrases;
}

/**
 * Valuable piece (knight, bishop, rook or queen) of the side `color` that, after its move, is attacked with no
 * defender while it was not already in that case before the move. Returns the most valuable, or null.
 * Limit: chess.js's `attackers()` ignores pins, a pinned attacker counts as an attacker.
 */
function findNewlyHangingPiece(
  before: Chess,
  after: Chess,
  color: "w" | "b",
): { type: keyof typeof PIECE_NAMES; square: Square } | null {
  const opponent = color === "w" ? "b" : "w";
  let best: { type: keyof typeof PIECE_NAMES; square: Square; value: number } | null = null;
  for (const square of SQUARES) {
    const piece = after.get(square);
    if (!piece || piece.color !== color) continue;
    if (piece.type === "k" || piece.type === "p") continue;
    const defendersAfter = after.attackers(square, color).length;
    const attackersAfter = after.attackers(square, opponent).length;
    if (defendersAfter !== 0 || attackersAfter === 0) continue;
    // A piece that was already without a defender before the move is not the consequence of that move.
    const pieceBefore = before.get(square);
    const wasThereBefore = pieceBefore && pieceBefore.color === color && pieceBefore.type === piece.type;
    if (wasThereBefore && before.attackers(square, color).length === 0) continue;
    if (!best || PIECE_VALUES[piece.type] > best.value) {
      best = { type: piece.type, square, value: PIECE_VALUES[piece.type] };
    }
  }
  return best && { type: best.type, square: best.square };
}

export type ExplainRejectedMoveInput = {
  /** Position before the tried move. */
  fenBefore: string;
  /** Position after the tried move (obtained by a legal move). */
  fenAfter: string;
  /** Side of the player who tried the move. */
  color: "w" | "b";
  /** The engine's best opposing reply (UCI): if it does not take the piece, we do not call it lost. */
  replyUci?: string;
};

/**
 * Tactically explains why a rejected move is bad, without giving centipawns, when verifiable from
 * the two positions: the move leaves en prise, with no defender, a valuable piece that was not before.
 * Unparried checks and missed mates in one are not handled here: a legal move never leaves its king in
 * check, and positions where a mate is involved follow another path in the exercise.
 * Returns a sentence (in the active language), or null if no motif is detected.
 */
export function explainRejectedMove(input: ExplainRejectedMoveInput): string | null {
  let before: Chess;
  let after: Chess;
  try {
    before = new Chess(input.fenBefore);
    after = new Chess(input.fenAfter);
  } catch {
    return null;
  }
  const hanging = findNewlyHangingPiece(before, after, input.color);
  if (!hanging) return null;
  if (input.replyUci && input.replyUci.slice(2, 4) !== hanging.square) return null;
  // The move took at least equivalent opposing material: the piece is not lost “for free”.
  const opponent = input.color === "w" ? "b" : "w";
  if (materialOf(before, opponent) - materialOf(after, opponent) >= PIECE_VALUES[hanging.type]) return null;
  const fem = Boolean(feminine(hanging.type));
  const sentence = inFrench()
    ? `${PIECE_POSSESSIVES[hanging.type]} ${PIECE_NAMES[hanging.type]} ${hanging.square} est ${fem ? "laissée" : "laissé"} en prise et peut être ${fem ? "capturée" : "capturé"} gratuitement.`
    : `${PIECE_POSSESSIVES[hanging.type]} ${PIECE_NAMES[hanging.type]} ${hanging.square} is left hanging and can be captured for free.`;

  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
