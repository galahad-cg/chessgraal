import { Chess, type PieceSymbol, type Square } from "chess.js";
import { legalMoves, type LegalMove } from "./legalMoves";
import { getActiveLanguage, inLanguage } from "../i18n";
import { PIECE_NAMES, pieceValue } from "./pieceInfo";
import type { TacticalMotif } from "./types";

/**
 * Overloading, deflection and removal of the defender, read over three moves: a move lures a defender (it recaptures) or
 * takes it, and what it guarded falls. All legal recaptures are tried, the engine not always having played the right one.
 * Like the other detectors: when in doubt, it stays silent.
 */
export type Deflection = {
  /** `overload`: the defender guarded two pieces, including the one just taken. `deflection`: it was offered a piece to make it leave. `removal`: it was taken itself. */
  kind: "overload" | "deflection" | "removal";
  lure: LegalMove;
  reply: LegalMove;
  blow: LegalMove;
  mate: boolean;
  /** The defender was driven away by a check, not lured by a piece to take. */
  check?: boolean;
  /** The lured piece did not guard what falls: it stood in the way, shielding it. */
  shield?: boolean;
};

/** Only kings and pawns left: a pawn won is then decisive, and a lure for a pawn is worth naming. */
const pawnEnding = (position: Chess) => position.board().every((rank) => rank.every((square) => !square || square.type === "p" || square.type === "k"));

const uciParts = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** Net gain of a capture, the exchange replayed in legal moves: each side may stop. */
export function exchangeResult(position: Chess, move: LegalMove): number {
  position.move({ from: move.from, to: move.to, promotion: move.promotion });
  const replies = legalMoves(position).filter((reply) => reply.to === move.to && reply.captured);
  const cheapest = replies.sort((first, second) => pieceValue(first.piece) - pieceValue(second.piece))[0];
  const lost = cheapest ? Math.max(0, exchangeResult(position, cheapest)) : 0;
  position.undo();
  return pieceValue(move.captured!) - lost;
}

/** The position where the defender still guards: after the lure, unless it checks (giving the move back would leave a king in check), then before it. */
const unchecked = (lure: LegalMove) => (new Chess(lure.after).isCheck() ? lure.before : lure.after);

/**
 * What the blow earned while the defender stood at its post. After a checking lure, the move is given back to the attacker only when
 * the checking piece itself strikes (the check then vanishes); otherwise the comparison is made before the lure, where a blow it made
 * possible is unknown. Either way the piece must have been really defended: if it fell anyway, that is a double attack, not a deflection.
 */
function gainBeforeLure(lure: LegalMove, blow: LegalMove): number | null {
  if (unchecked(lure) === lure.after) return gainWithDefender(lure.after, blow);
  const before = blow.from === lure.to ? gainWithDefender(lure.after, blow) : gainWithDefender(lure.before, blow, true);
  return before === null || before > 0 ? null : before;
}

/** What the same capture would earn if the defender had not moved: we give the move back to the attacker, without their move. */
function gainWithDefender(lureAfter: string, blow: LegalMove, strict = false): number | null {
  try {
    const parts = lureAfter.split(" ");
    parts[1] = blow.color;
    parts[3] = "-";
    const position = new Chess(parts.join(" "));
    const same = legalMoves(position).find((move) => move.from === blow.from && move.to === blow.to);
    // Illegal before (a king may not take a guarded piece): the defender's departure is what makes the capture possible, it earned nothing until then.
    if (!same) return strict && blow.piece !== "k" ? null : 0;
    return same.captured ? exchangeResult(position, same) : 0;
  } catch {
    return null;
  }
}

/** What the recapture `reply` costs: the best capture (or the mate) on a square that the defender guarded and no longer guards. With `removal`, the defender is the piece that `lure` took. */
function punishment(lure: LegalMove, reply: LegalMove, removal = false, shields = false): { blow: LegalMove; mate: boolean; shield: boolean } | null {
  const after = new Chess(reply.after);
  // Recapturing already costs on the square itself: the reason is there, the defender's post has nothing to do with it. Only a mate remains to be said.
  const costly = legalMoves(after).some((move) => move.to === reply.to && move.captured && exchangeResult(after, move) > pieceValue(reply.captured!));
  const start = removal ? lure.before : unchecked(lure);
  const board = new Chess(start);
  const guardedBefore = (square: Square) => board.attackers(square, reply.color).includes((removal ? lure.to : reply.from) as Square);
  // The lured piece stood between the attacker and its target: it shielded what falls (a rook on the diagonal of the queen it covered).
  const shielded = (blow: LegalMove) => shields && !removal && between(blow.from as Square, blow.to as Square).includes(reply.from as Square);
  let best: { blow: LegalMove; mate: boolean; shield: boolean; gain: number } | null = null;
  for (const blow of legalMoves(after)) {
    if (blow.to === reply.to) continue;
    const shield = !guardedBefore(blow.to as Square);
    if (shield && !shielded(blow)) continue;
    after.move({ from: blow.from, to: blow.to, promotion: blow.promotion });
    const mate = after.isCheckmate();
    after.undo();
    if (mate) return { blow, mate, shield };
    if (costly || !blow.captured || pieceValue(blow.captured) < (removal || pawnEnding(after) ? 1 : 3)) continue;
    const gain = exchangeResult(after, blow);
    // Another defender stays on the piece: it does not fall, and saying it is no longer guarded would be false.
    if (removal && gain < pieceValue(blow.captured)) continue;
    const before = removal ? gainWithDefender(start, blow) : gainBeforeLure(lure, blow);
    // The capture must become possible thanks to the defender's departure, and the combination must pay off, lure included.
    if (before === null || before >= gain || gain + (lure.captured ? pieceValue(lure.captured) : 0) - pieceValue(reply.captured!) < 1) continue;
    if (!best || gain > best.gain) best = { blow, mate, shield, gain };
  }
  return best;
}

/** What the line earns for the side that starts it, captures by both sides counted over its first half-moves (six by default). */
function lineBalance(fen: string, line: string[], plies = 6): number {
  const chess = new Chess(fen);
  const mover = chess.turn();
  let balance = 0;
  for (const uci of line.slice(0, plies)) {
    const move = chess.move(uciParts(uci));
    if (move.captured) balance += (move.color === mover ? 1 : -1) * pieceValue(move.captured);
  }
  return balance;
}

/** Is the first move of `line` an overloading, a deflection or a removal of the defender? Every legal recapture must be punished: if one of them costs nothing, the lure is not one. */
export function lineDeflection(fen: string, line: string[]): Deflection | null {
  return luredDefender(fen, line) ?? chasedDefender(fen, line) ?? capturedDefender(fen, line);
}

/** Lichess's values, the king above all (`king_values`), and its piece type numbers (a guard of its rule compares a value with one). */
const LICHESS_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
const LICHESS_TYPES: Record<string, number> = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };

/** Squares the piece standing on `from` attacks in `fen`. */
function attackedFrom(fen: string, from: Square): Set<Square> {
  const chess = new Chess(fen);
  const piece = chess.get(from);
  if (!piece) return new Set();
  return new Set(chess.board().flat().map((_, index) => `${"abcdefgh"[index % 8]}${8 - Math.floor(index / 8)}` as Square).filter((square) => chess.attackers(square, piece.color).includes(from)));
}

/**
 * Lichess's deflection, on any move of the line: after a check, or a piece taken where it was offered, the piece that answered
 * no longer guards a square it guarded, where the next move takes (not a bigger piece with a smaller one) or promotes.
 * `ply` is the half-move of the lure in the line.
 */
export function guardLeft(fen: string, line: string[]): { deflection: Deflection; ply: number } | null {
  const steps = lineSteps(fen, line);
  for (let ply = 0; ply + 2 < steps.length; ply += 2) {
    const [lure, reply, blow] = [steps[ply], steps[ply + 1], steps[ply + 2]];
    if (!blow.captured && !blow.promotion) continue;
    if (blow.captured && LICHESS_VALUES[blow.captured] > LICHESS_VALUES[blow.piece]) continue;
    if (lure.captured && LICHESS_VALUES[lure.captured] >= LICHESS_TYPES[lure.piece]) continue;
    if (blow.to === reply.to || blow.to === lure.to) continue;
    const check = new Chess(lure.after).isCheck();
    if (reply.to !== lure.to && !check) continue;
    const guarded = attackedFrom(lure.after, reply.from);
    if (!guarded.has(blow.to) && !(blow.promotion && blow.to[0] === reply.from[0] && guarded.has(blow.from))) continue;
    if (attackedFrom(reply.after, reply.to).has(blow.to)) continue;
    const mate = new Chess(blow.after).isCheckmate();
    return { deflection: { kind: "deflection", lure, reply, blow, mate, ...(reply.to !== lure.to ? { check: true } : {}) }, ply };
  }
  return null;
}

/** The legal moves of `line`, up to the first that is not. */
function lineSteps(fen: string, line: string[]): LegalMove[] {
  const steps: LegalMove[] = [];
  let position = fen;
  for (const uci of line) {
    const move = played(position, uci);
    if (!move) break;
    steps.push(move);
    position = move.after;
  }
  return steps;
}

/** Lichess's `is_defended`: a guard of the piece's side, also through an enemy line piece that would take first. */
function defendedOn(fen: string, color: "w" | "b", square: Square): boolean {
  const board = new Chess(fen);
  if (board.attackers(square, color).length) return true;
  return board.attackers(square, color === "w" ? "b" : "w").some((from) => {
    if (!"qrb".includes(board.get(from)?.type ?? "")) return false;
    const without = new Chess(fen);
    without.remove(from);
    return without.attackers(square, color).length > 0;
  });
}

/** Squares strictly between two squares on one line (rank, file or diagonal); empty otherwise. */
function squaresBetween(from: string, to: string): string[] {
  const [fx, fy, tx, ty] = [from.charCodeAt(0), Number(from[1]), to.charCodeAt(0), Number(to[1])];
  if (fx !== tx && fy !== ty && Math.abs(tx - fx) !== Math.abs(ty - fy)) return [];
  const [dx, dy] = [Math.sign(tx - fx), Math.sign(ty - fy)];
  const squares: string[] = [];
  for (let x = fx + dx, y = fy + dy; x !== tx || y !== ty; x += dx, y += dy) squares.push(`${String.fromCharCode(x)}${y}`);
  return squares;
}

/** Lichess's `is_in_bad_spot`: the piece on `square` is attacked, and either undefended or attackable by a smaller piece than the king. */
function badSpot(fen: string, square: Square): boolean {
  const board = new Chess(fen);
  const piece = board.get(square);
  if (!piece) return false;
  const attackers = board.attackers(square, piece.color === "w" ? "b" : "w");
  return attackers.length > 0 && (!defendedOn(fen, piece.color, square) || attackers.some((from) => {
    const type = board.get(from)?.type;
    return Boolean(type) && type !== "k" && LICHESS_VALUES[type!] < LICHESS_VALUES[piece.type];
  }));
}

/**
 * Lichess's skewer, on any move of the line from the second on: a line piece takes, without mating, what a more valuable piece
 * left behind it by stepping off that very line, and what it takes stood badly (undefended, or attackable by a smaller piece).
 * `front` is the reply that stepped aside, `blow` the capture behind it, `ply` the half-move of the blow in the line,
 * `aim` the move just before that brought the line piece onto the line (null if it already stood there).
 */
export function lineSkewer(fen: string, line: string[]): { aim: LegalMove | null; front: LegalMove; blow: LegalMove; ply: number } | null {
  const steps = lineSteps(fen, line);
  for (let ply = 2; ply < steps.length; ply += 2) {
    const [front, blow] = [steps[ply - 1], steps[ply]];
    const moved = blow.promotion ?? blow.piece;
    if (!blow.captured || !"qrb".includes(moved) || new Chess(blow.after).isCheckmate()) continue;
    if (front.to === blow.to || !squaresBetween(blow.from, blow.to).includes(front.from)) continue;
    if (LICHESS_VALUES[front.promotion ?? front.piece] > LICHESS_VALUES[blow.captured] && badSpot(front.after, blow.to as Square)) {
      return { aim: steps[ply - 2].to === blow.from ? steps[ply - 2] : null, front, blow, ply };
    }
  }
  return null;
}

/** The first double check the side on the move gives in the line, with its half-move; null without one. */
export function lineDoubleCheck(fen: string, line: string[]): { move: LegalMove; ply: number } | null {
  const steps = lineSteps(fen, line);
  for (let ply = 0; ply < steps.length; ply += 2) {
    const board = new Chess(steps[ply].after);
    const king = board.findPiece({ type: "k", color: board.turn() })[0];
    if (king && board.attackers(king, steps[ply].color).length > 1) return { move: steps[ply], ply };
  }
  return null;
}

/**
 * Lichess's discovered attack, on any move of the line: a check given by another piece than the one that moves (`blow` null), or a move that
 * steps off a line of its own side, along which the next move takes. `seen`: the piece taken was already attacked once the line opened.
 */
export function lineDiscovery(fen: string, line: string[]): { move: LegalMove; ply: number; blow: LegalMove | null; seen: boolean } | null {
  const steps = lineSteps(fen, line);
  for (let ply = 0; ply < steps.length; ply += 2) {
    const board = new Chess(steps[ply].after);
    const king = board.findPiece({ type: "k", color: board.turn() })[0];
    const checkers = king ? board.attackers(king, steps[ply].color) : [];
    if (checkers.length && !checkers.includes(steps[ply].to as Square)) return { move: steps[ply], ply, blow: null, seen: true };
  }
  for (let ply = 0; ply + 2 < steps.length; ply += 2) {
    const [move, reply, blow] = [steps[ply], steps[ply + 1], steps[ply + 2]];
    if (!blow.captured) continue;
    if (reply.to === blow.to) return null;
    if (!squaresBetween(blow.from, blow.to).includes(move.from) || blow.to === move.to || blow.from === move.to || /[kq]/.test(move.flags)) continue;
    const opened = new Chess(move.after);
    return { move, ply, blow, seen: opened.get(blow.to as Square)?.color === reply.color && opened.attackers(blow.to as Square, move.color).includes(blow.from as Square) };
  }
  return null;
}

/**
 * Lichess's intermediate move: the opponent has just captured on a square, taking back at once was legal, but another move is slipped in
 * first and the same capture follows. The reply in between must not be made by a guard of that square (that would be a deflection).
 * `exchangeSquare`: where the opponent captured just before the line. `slipped` is the intermediate move, `capture` the one put off,
 * `ply` the half-move of `slipped` in the line.
 */
export function lineIntermezzo(fen: string, line: string[], exchangeSquare: string | null = null): { slipped: LegalMove; capture: LegalMove; ply: number } | null {
  const steps = lineSteps(fen, line);
  for (let at = 2; at < steps.length; at += 2) {
    const [slipped, reply, capture] = [steps[at - 2], steps[at - 1], steps[at]];
    if (!capture.captured || slipped.to === capture.to) continue;
    if (new Chess(slipped.after).attackers(capture.to as Square, reply.color).includes(reply.from as Square)) continue;
    const before = steps[at - 3];
    const justTaken = before ? Boolean(before.captured) && before.to === capture.to : exchangeSquare === capture.to;
    return justTaken && played(slipped.before, line[at]) ? { slipped, capture, ply: at - 2 } : null;
  }
  return null;
}

/**
 * Lichess's fork, on any move of the line but the last: a piece that does not stand badly attacks at least two pieces (pawns left out),
 * each worth more than itself, or undefended and not attacking it back. `targets` go from the king down, `ply` is the half-move of the
 * fork in the line, `cashed` the square where the forking piece then takes one of its targets (such a fork is preferred; null otherwise).
 */
export function lineFork(fen: string, line: string[]): { fork: LegalMove; targets: { type: PieceSymbol; square: Square }[]; ply: number; cashed: Square | null } | null {
  const steps = lineSteps(fen, line);
  let first: ReturnType<typeof lineFork> = null;
  for (let ply = 0; ply + 1 < steps.length; ply += 2) {
    const fork = steps[ply];
    const from = fork.to as Square;
    if (badSpot(fork.after, from)) continue;
    const board = new Chess(fork.after);
    const rival = fork.color === "w" ? "b" : "w";
    const back = board.attackers(from, rival);
    const targets = board.board().flat().filter((piece) => piece !== null).filter(({ type, color, square }) => color === rival && type !== "p" && board.attackers(square, fork.color).includes(from)
      && (LICHESS_VALUES[type] > LICHESS_VALUES[fork.promotion ?? fork.piece] || (!back.includes(square) && !defendedOn(fork.after, rival, square))))
      .sort((a, b) => LICHESS_VALUES[b.type] - LICHESS_VALUES[a.type]).map(({ type, square }) => ({ type, square }));
    if (targets.length < 2) continue;
    const next = steps[ply + 2];
    const cashed = next?.captured && next.from === from && targets.some(({ square }) => square === next.to) ? (next.to as Square) : null;
    const found = { fork, targets, ply, cashed };
    if (cashed) return found;
    first ??= found;
  }
  return first;
}

/**
 * Lichess's removal of the defender, on any move of the line: a capture that is no check takes a piece guarding a square,
 * and two moves later another piece mates or takes there what is left unguarded (not a bigger piece with a smaller one).
 * `ply` is the half-move of the capture in the line.
 */
export function guardTaken(fen: string, line: string[]): { deflection: Deflection; ply: number } | null {
  const steps = lineSteps(fen, line);
  for (let ply = 0; ply + 2 < steps.length; ply += 2) {
    const [lure, reply, blow] = [steps[ply], steps[ply + 1], steps[ply + 2]];
    const mate = new Chess(blow.after).isCheckmate();
    const moved = blow.promotion ?? blow.piece;
    const unguarded = blow.captured && moved !== "k" && LICHESS_VALUES[blow.captured] <= LICHESS_VALUES[moved] && reply.to !== blow.to && !defendedOn(blow.before, reply.color, blow.to as Square);
    if (!mate && !unguarded) continue;
    if (!lure.captured || new Chess(lure.after).isCheck() || lure.to === blow.from || new Chess(lure.before).isCheck()) continue;
    if (!new Chess(lure.before).attackers(blow.to as Square, reply.color).includes(lure.to as Square)) continue;
    return { deflection: { kind: "removal", lure, reply, blow, mate }, ply };
  }
  return null;
}

/** Squares strictly between two squares on a common line (empty otherwise). */
function between(from: Square, to: Square): Square[] {
  const df = to.charCodeAt(0) - from.charCodeAt(0);
  const dr = Number(to[1]) - Number(from[1]);
  if (df && dr && Math.abs(df) !== Math.abs(dr)) return [];
  const steps = Math.max(Math.abs(df), Math.abs(dr));
  return Array.from({ length: Math.max(0, steps - 1) }, (_, index) => `${String.fromCharCode(from.charCodeAt(0) + Math.sign(df) * (index + 1))}${Number(from[1]) + Math.sign(dr) * (index + 1)}` as Square);
}

const played = (fen: string, uci: string | undefined) => (uci ? legalMoves(new Chess(fen)).find((move) => move.lan === uci) : undefined);

/**
 * The deflection read on the engine line itself: a check drives a defender away (often the king), or the king recaptures the lure,
 * and the next move takes what it guarded, which it could not take before.
 */
function chasedDefender(fen: string, line: string[]): Deflection | null {
  try {
    const lure = played(fen, line[0]);
    if (!lure || (lure.captured && pieceValue(lure.captured) > pieceValue(lure.piece))) return null;
    const reply = played(lure.after, line[1]);
    const blow = reply && played(reply.after, line[2]);
    if (!reply || !blow || blow.to === reply.to) return null;
    // The defender stood on the line of the blow: it shielded the piece behind it, which is a skewer.
    if (between(blow.from, blow.to).includes(reply.from)) return null;
    const check = new Chess(lure.after).isCheck();
    const recapture = reply.to === lure.to && !!reply.captured;
    if (!check && !recapture) return null;
    // The defender guarded the square before its move, and no longer does after it.
    if (!new Chess(lure.after).attackers(blow.to, reply.color).includes(reply.from) || new Chess(reply.after).attackers(blow.to, reply.color).includes(reply.to)) return null;
    const after = new Chess(reply.after);
    after.move({ from: blow.from, to: blow.to, promotion: blow.promotion });
    const mate = after.isCheckmate();
    after.undo();
    if (!mate) {
      // A recapture that only drops a pawn behind it is not worth naming the defender: the lesson lies elsewhere (the structure, the king),
      // except in a pawn ending, where that pawn is the game.
      if (!blow.captured || (recapture && pieceValue(blow.captured) < 3 && !pawnEnding(after))) return null;
      // Recapturing already costs on the square itself: the defender’s post has nothing to do with it.
      if (recapture && legalMoves(after).some((move) => move.to === reply.to && move.captured && exchangeResult(after, move) > pieceValue(reply.captured!))) return null;
      const gain = exchangeResult(after, blow);
      const before = gainBeforeLure(lure, blow);
      // A promoted piece taken at once cost only its pawn.
      const lost = reply.captured ? (lure.promotion && recapture ? pieceValue("p") : pieceValue(reply.captured)) : 0;
      if (gain < 1 || before === null || before >= gain) return null;
      // The trade on the spot may be even: the line must then show the material won in its next moves (the piece that recaptured still hangs, a pawn falls next).
      if (gain + (lure.captured ? pieceValue(lure.captured) : 0) - lost < 1 && lineBalance(fen, line, 8) < 1) return null;
    }
    return { kind: recapture && lure.captured ? "overload" : "deflection", lure, reply, blow, mate, check: !recapture };
  } catch {
    return null;
  }
}

/**
 * The removal read on the engine line: the first move takes a piece that guarded a square, and the next move wins
 * on that square what it could not win while the piece stood there (Lichess “capturing defender”).
 */
export function capturedDefender(fen: string, line: string[]): Deflection | null {
  try {
    const lure = played(fen, line[0]);
    if (!lure?.captured) return null;
    const reply = played(lure.after, line[1]);
    const blow = reply && played(reply.after, line[2]);
    if (!reply || !blow || blow.piece === "k" || blow.to === reply.to || blow.to === lure.to) return null;
    // The piece that took the defender takes again: that is a double attack, not a removal.
    if (blow.from === lure.to) return null;
    // The piece taken guarded the square, and what stands there now stood there then.
    const start = new Chess(lure.before);
    if (!start.attackers(blow.to, reply.color).includes(lure.to) || start.get(blow.to)?.type !== blow.captured) return null;
    const after = new Chess(reply.after);
    after.move({ from: blow.from, to: blow.to, promotion: blow.promotion });
    const mate = after.isCheckmate();
    after.undo();
    if (!mate) {
      if (!blow.captured) return null;
      // The piece falls outright: another defender left on it would make “no longer guards” false.
      const gain = exchangeResult(after, blow);
      const before = gainWithDefender(lure.before, blow);
      if (gain < pieceValue(blow.captured) || before === null || before >= gain || pieceValue(lure.captured) + gain - (reply.captured ? pieceValue(reply.captured) : 0) < 1) return null;
    }
    return { kind: "removal", lure, reply, blow, mate };
  } catch {
    return null;
  }
}

function luredDefender(fen: string, line: string[]): Deflection | null {
  if (!line.length) return null;
  try {
    const chess = new Chess(fen);
    const lure = chess.move(uciParts(line[0]));
    // Taking something bigger than oneself pays off anyway: it is not a lure.
    if (lure.captured && pieceValue(lure.captured) > pieceValue(lure.piece)) return null;
    const replies = legalMoves(chess).filter((move) => move.to === lure.to && move.captured);
    if (!replies.length) return null;
    let punished = replies.map((reply) => ({ reply, found: reply.piece === "k" ? null : punishment(lure, reply) }));
    const removal = !!lure.captured && punished.some(({ found }) => !found);
    if (removal) punished = replies.map((reply) => ({ reply, found: punishment(lure, reply, true) }));
    // Last, a recapture that uncovers what the piece shielded: taking a defender or overloading one says more, when either holds.
    const shielding = punished.some(({ found }) => !found);
    if (shielding) punished = replies.map((reply) => ({ reply, found: reply.piece === "k" ? null : punishment(lure, reply, false, true) }));
    if (punished.some(({ found }) => !found)) return null;
    // The recapture the line plays, otherwise the most natural one: that of the cheapest piece.
    const played = punished.find(({ reply }) => line[1] === `${reply.from}${reply.to}`) ?? punished.sort((a, b) => pieceValue(a.reply.piece) - pieceValue(b.reply.piece))[0];
    // The engine does not recapture: it had better, unless its line costs it at least what was meant to fall.
    const owed = played.found!.blow.captured ? pieceValue(played.found!.blow.captured) : 1;
    if (removal && line[1] && !replies.some((reply) => line[1].startsWith(`${reply.from}${reply.to}`)) && lineBalance(fen, line) < owed) return null;
    return { kind: removal && !shielding ? "removal" : lure.captured ? "overload" : "deflection", lure, reply: played.reply, blow: played.found!.blow, mate: played.found!.mate, shield: played.found!.shield || undefined };
  } catch {
    return null;
  }
}

const FEMININE: Record<string, string> = { ton: "ta", son: "sa", le: "la" };

const ENGLISH_NAMES: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const ENGLISH_OWNERS: Record<"ton" | "son" | "le", string> = { ton: "your", son: "their", le: "the" };

/** The theme to announce before the solution (in the active language). */
export function deflectionTheme(kind: Deflection["kind"]): string {
  if (getActiveLanguage() !== "fr") return { overload: "an overload", deflection: "a deflection", removal: "removing the defender" }[kind];
  return { overload: "une surcharge", deflection: "une déviation", removal: "une élimination du défenseur" }[kind];
}

/**
 * The sentence, without a capital or full stop: `owner` says whose the defender is (“ton”, “son”, or “le” when we do not know who is reading).
 * `captureSaid`: the text before already names the piece the first move takes (“to capture a queen”), so a removal does not name it again.
 */
export function deflectionText({ kind, lure, reply, blow, mate, check, shield }: Deflection, owner: "ton" | "son" | "le", captureSaid = false): string {
  if (getActiveLanguage() !== "fr") {
    const english = (type: string) => `${ENGLISH_OWNERS[owner]} ${ENGLISH_NAMES[type]}`;
    const cost = mate ? `${blow.to}, and it is mate` : `${english(blow.captured!)} ${blow.to}`;
    if (kind === "removal" && captureSaid) return `defender removal: the capture on ${lure.to} leaves ${mate ? `${blow.to} unguarded, and it is mate` : `${english(blow.captured!)} ${blow.to} unguarded`}`;
    if (kind === "removal") return `defender removal: ${english(lure.captured!)} ${lure.to} no longer guards ${cost}`;
    if (check) return `deflection: the check drives ${english(reply.piece)} ${reply.from} away from ${cost}`;
    const exposed = mate ? `opening the line to ${blow.to}, and it is mate` : `exposing ${cost}`;
    return `${kind === "overload" ? "overload" : "deflection"}: ${english(reply.piece)} ${reply.from} cannot ${kind === "overload" ? "recapture" : `capture on ${reply.to}`} without ${shield ? exposed : `letting go of ${cost}`}`;
  }
  const piece = (type: string) => `${type === "r" || type === "q" ? FEMININE[owner] : owner} ${PIECE_NAMES[type]}`;
  const loss = mate ? `${blow.to}, et c’est mat` : `${piece(blow.captured!)} ${blow.to}`;
  if (kind === "removal" && captureSaid) return `élimination du défenseur : la prise en ${lure.to} laisse ${mate ? `${blow.to} sans garde, et c’est mat` : `${piece(blow.captured!)} ${blow.to} sans garde`}`;
  if (kind === "removal") return `élimination du défenseur : ${piece(lure.captured!)} ${lure.to} ne garde plus ${loss}`;
  if (check) return `déviation : l’échec chasse ${piece(reply.piece)} ${reply.from}, qui lâche ${loss}`;
  const action = kind === "overload" ? "reprendre" : `prendre en ${reply.to}`;
  // A piece that only stood in the way does not let go of what falls: it uncovers it.
  const exposed = mate ? `ouvrir la ligne vers ${blow.to}, et c’est mat` : `découvrir ${loss}`;
  return `${kind === "overload" ? "surcharge" : "déviation"} : ${piece(reply.piece)} ${reply.from} ne peut pas ${action} sans ${shield ? exposed : `lâcher ${loss}`}`;
}

const MOTIF_LABELS: Record<Deflection["kind"], string> = { overload: "Surcharge possible", deflection: "Déviation possible", removal: "Élimination du défenseur possible" };

/** For the Review: the motif created by a move played. */
export function deflectionMotif(move: { san: string; uci: string; fenBefore: string }): TacticalMotif | null {
  const found = lineDeflection(move.fenBefore, [move.uci]);
  if (!found) return null;
  // Saved in the analysis: always in French, whatever the active language.
  const text = inLanguage("fr", () => deflectionText(found, "le"));
  return { type: found.kind, label: MOTIF_LABELS[found.kind], description: `Après ${move.san}, ${text.slice(text.indexOf(": ") + 2)}.` };
}
