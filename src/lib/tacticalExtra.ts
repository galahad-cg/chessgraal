import { Chess, type Square } from "chess.js";
import { legalMoves } from "./legalMoves";
import type { ParsedGame, TacticalMotif } from "./types";
import { PIECE_NAMES, pieceValue } from "./pieceInfo";

/**
 * Cautious detectors: discovered attack, trapped piece, back-rank mate (carried out or threatened).
 * Each detector prefers to miss a motif rather than report a false one: when in doubt, it stays silent.
 */

type Side = "w" | "b";
type Played = ParsedGame["moves"][number];

const FILES = "abcdefgh";
const SLIDERS = new Set(["b", "r", "q"]);

const other = (color: Side): Side => (color === "w" ? "b" : "w");
const the = (type: string) => `${type === "r" || type === "q" ? "la" : "le"} ${PIECE_NAMES[type] ?? "pièce"}`;
const coords = (square: string) => [square.charCodeAt(0) - 97, Number(square[1]) - 1];

/** The `middle` square is strictly between `a` and `b` on the same rank, file or diagonal. */
function isBetween(a: string, middle: string, b: string): boolean {
  const [af, ar] = coords(a);
  const [mf, mr] = coords(middle);
  const [bf, br] = coords(b);
  const df = Math.sign(bf - af);
  const dr = Math.sign(br - ar);
  const aligned = af === bf || ar === br || Math.abs(bf - af) === Math.abs(br - ar);
  if (!aligned || (df === 0 && dr === 0)) return false;
  const steps = Math.max(Math.abs(bf - af), Math.abs(br - ar));
  for (let step = 1; step < steps; step++) {
    if (af + df * step === mf && ar + dr * step === mr) return true;
  }
  return false;
}

/** Same position, but it is `color`'s turn to play (no en passant). Null if the position is unusable. */
function withTurn(fen: string, color: Side): Chess | null {
  try {
    const parts = fen.split(" ");
    if (parts.length < 4) return null;
    parts[1] = color;
    parts[3] = "-";
    return new Chess(parts.join(" "));
  } catch {
    return null;
  }
}

/** Attackers of a square whose capture is legal (a pinned piece does not count). Position where `attacker` is to move. */
function legalCaptures(position: Chess, square: string) {
  return legalMoves(position).filter((m) => m.to === square && m.flags.includes("c"));
}

// --- Discovered attack ----------------------------------------------------------------------------------------

/**
 * The move clears the line of a rook, bishop or queen of the same side, which then aims at an opposing piece (≥ knight,
 * king excluded) that it was not attacking before. The moved piece must really have been on the line, and
 * the target must be undefended or more valuable than the attacker: otherwise the attack threatens nothing.
 */
export function findDiscoveredAttack(color: Side, from: string, to: string, before: Chess, after: Chess): { slider: Square; sliderType: string; target: Square; targetType: string } | null {
  for (const row of after.board()) {
    for (const target of row) {
      if (!target || target.color === color || target.type === "k" || pieceValue(target.type) < 3) continue;
      const attackersBefore = before.attackers(target.square, color) as string[];
      const attackersAfter = after.attackers(target.square, color) as string[];
      const defended = (after.attackers(target.square, other(color)) as string[]).length > 0;

      for (const square of attackersAfter) {
        if (square === to || attackersBefore.includes(square)) continue;
        const slider = after.get(square as never);
        if (!slider || !SLIDERS.has(slider.type)) continue;
        // The line went through the moved piece's starting square.
        if (!isBetween(square, from, target.square)) continue;
        if (defended && pieceValue(target.type) <= pieceValue(slider.type)) continue;
        // Mutual attack: the target, to move, can capture the attacker without losing out (attacker undefended, or at least as valuable).
        const sliderDefended = (after.attackers(square as never, color) as string[]).length > 0;
        const targetTakesFirst = legalMoves(after)
          .some((m) => m.from === target.square && m.to === square);
        if (targetTakesFirst && (!sliderDefended || pieceValue(slider.type) >= pieceValue(target.type))) continue;

        return { slider: square as Square, sliderType: slider.type, target: target.square, targetType: target.type };
      }
    }
  }
  return null;
}

function detectDiscoveredAttack(move: Played, before: Chess, after: Chess): TacticalMotif | null {
  const found = findDiscoveredAttack(move.color as Side, move.uci.slice(0, 2), move.uci.slice(2, 4), before, after);
  if (!found) return null;
  return {
    type: "discovered-attack",
    label: "Attaque à la découverte possible",
    description:
      `Après ${move.san}, ${the(found.sliderType)} ${found.slider} vise ${the(found.targetType)} ${found.target}, ` +
      `ligne que cette pièce ne contrôlait pas avant le coup (la pièce déplacée la gênait). ` +
      "L'adversaire peut répondre : vérifie la variante moteur avant d'y voir un gain matériel.",
  };
}

// --- Trapped piece --------------------------------------------------------------------------------------------

/** True if the piece standing on `square` (after its side's move) would be lost: legal capture by a weaker piece, or undefended. */
function isLostAfterMove(position: Chess, square: string, pieceType: string, owner: Side): boolean {
  const captures = legalCaptures(position, square);
  if (!captures.length) return false;
  const cheapest = Math.min(...captures.map((m) => pieceValue(m.piece)));
  const defenders = (position.attackers(square as never, owner) as string[]).length;
  return cheapest < pieceValue(pieceType) || defenders === 0;
}

/**
 * Opposing piece (≥ knight, king excluded) that the move has just attacked and that finds no escape:
 * every legal move of the piece still loses it, no capture of the attacker is possible without loss,
 * and (if it was not threatened by a weaker piece) no defence protects it.
 */
function detectTrappedPiece(move: Played, before: Chess, after: Chess): TacticalMotif | null {
  const color = move.color as Side;
  const opponent = other(color);
  const from = move.uci.slice(0, 2);
  const to = move.uci.slice(2, 4);
  if (after.isGameOver()) return null;
  const passPosition = withTurn(move.fenAfter, color);
  if (!passPosition || after.isCheck()) return null;

  const opponentMoves = legalMoves(after);

  for (const row of after.board()) {
    for (const target of row) {
      if (!target || target.color !== opponent || target.type === "k" || pieceValue(target.type) < 3) continue;
      const square = target.square;
      const value = pieceValue(target.type);

      // The move must be the origin of the threat (new attacker), otherwise an old situation would be reported again.
      const attackersBefore = (before.attackers(square, color) as string[]).map((s) => (s === from ? to : s));
      const attackersAfter = after.attackers(square, color) as string[];
      if (!attackersAfter.some((s) => !attackersBefore.includes(s))) continue;

      // Real threat: legal capture by a less valuable piece, or piece without a defender.
      const threats = legalCaptures(passPosition, square);
      if (!threats.length) continue;
      const defenders = (after.attackers(square, opponent) as string[]).length;
      const cheapestThreat = Math.min(...threats.map((m) => pieceValue(m.piece)));
      const threatened = cheapestThreat < value || defenders === 0;
      if (!threatened) continue;

      // The piece must have no way out: safe move, check, or capture that makes up for its value.
      const ownMoves = opponentMoves.filter((m) => m.from === square);
      const escapes = ownMoves.some((m) => {
        const next = new Chess(after.fen());
        next.move({ from: m.from, to: m.to, promotion: m.promotion });
        if (next.isCheck()) return true;
        const gained = m.captured ? pieceValue(m.captured) : 0;
        return !isLostAfterMove(next, m.to, target.type, opponent) || gained >= value;
      });
      if (escapes) continue;

      // No other opposing move must save the piece: capture or blocking of the attacker, defender brought in, intermediate check.
      const saved = opponentMoves.some((m) => {
        if (m.from === square) return false;
        const next = new Chess(after.fen());
        next.move({ from: m.from, to: m.to, promotion: m.promotion });
        if (next.isCheck()) return true;
        const pass = next.isGameOver() ? null : next;
        if (!pass) return true;
        const remaining = legalCaptures(pass, square);
        if (!remaining.length) return true;
        const stillDefenders = (pass.attackers(square, opponent) as string[]).length;
        return !(Math.min(...remaining.map((c) => pieceValue(c.piece))) < value || stillDefenders === 0);
      });
      if (saved) continue;

      return {
        type: "trapped-piece",
        label: "Pièce piégée possible",
        description:
          `Après ${move.san}, ${the(target.type)} adverse ${square} subit une attaque et ses cases de fuite semblent toutes ` +
          "contrôlées ou défavorables. Un coup intermédiaire (échec, menace plus forte) peut le sauver : " +
          "vérifie la variante moteur avant de compter sur un gain.",
      };
    }
  }
  return null;
}

// --- Back-rank mate -------------------------------------------------------------------------------------------

/** The king of `victim` is on its back rank, and its neighbouring squares on the 2nd rank are occupied by its own pieces. */
function isBoxedOnBackRank(position: Chess, victim: Side): string | null {
  const backRank = victim === "w" ? "1" : "8";
  const secondRank = victim === "w" ? "2" : "7";
  for (const row of position.board()) {
    for (const piece of row) {
      if (!piece || piece.type !== "k" || piece.color !== victim) continue;
      if (piece.square[1] !== backRank) return null;
      const file = piece.square.charCodeAt(0) - 97;
      for (let f = Math.max(0, file - 1); f <= Math.min(7, file + 1); f++) {
        const neighbour = position.get(`${FILES[f]}${secondRank}` as never);
        if (!neighbour || neighbour.color !== victim) return null;
      }
      return piece.square;
    }
  }
  return null;
}

/** Mates in one on the opposing back rank, played by a rook or a queen, against a king walled in by its pieces. */
function backRankMates(position: Chess, attacker: Side): string[] {
  const victim = other(attacker);
  const backRank = victim === "w" ? "1" : "8";
  const mates: string[] = [];
  for (const candidate of legalMoves(position)) {
    if (candidate.color !== attacker || (candidate.piece !== "r" && candidate.piece !== "q")) continue;
    if (candidate.to[1] !== backRank) continue;
    const next = new Chess(position.fen());
    next.move({ from: candidate.from, to: candidate.to, promotion: candidate.promotion });
    if (!next.isCheckmate()) continue;
    if (!isBoxedOnBackRank(next, victim)) continue;
    const checkers = (next.attackers(findKing(next, victim), attacker) as string[]);
    if (checkers.length !== 1 || checkers[0] !== candidate.to) continue;
    mates.push(candidate.san);
  }
  return mates;
}

function findKing(position: Chess, color: Side): never {
  return (position.findPiece({ type: "k", color })[0] ?? "a1") as never;
}

function detectBackRank(move: Played, before: Chess, after: Chess): TacticalMotif | null {
  const color = move.color as Side;
  const victim = other(color);

  if (after.isCheckmate()) {
    const kingSquare = isBoxedOnBackRank(after, victim);
    const checkers = after.attackers(findKing(after, victim), color) as string[];
    const checker = checkers.length === 1 ? after.get(checkers[0] as never) : null;
    if (kingSquare && checker && (checker.type === "r" || checker.type === "q") && checkers[0][1] === kingSquare[1]) {
      return {
        type: "back-rank-mate",
        label: "Mat du couloir",
        description:
          `${move.san} met mat sur la dernière rangée : le roi ${kingSquare} est bloqué par ses propres pièces ` +
          "devant lui. Penser à faire une case de fuite (« luft ») évite ce motif.",
      };
    }
    return null;
  }

  // Threat: the side to move could mate on the last rank if it moved again, which was not the case before the move.
  if (after.isCheck() || after.isGameOver()) return null;
  const passPosition = withTurn(move.fenAfter, color);
  if (!passPosition || !isBoxedOnBackRank(passPosition, victim)) return null;
  if (backRankMates(before, color).length > 0) return null;
  const threats = backRankMates(passPosition, color);
  if (!threats.length) return null;
  return {
    type: "back-rank-threat",
    label: "Menace de mat du couloir",
    description:
      `Après ${move.san}, ${threats[0]} serait mat sur la dernière rangée si l'adversaire ne réagit pas : son roi n'a pas ` +
      "de case de fuite. Il peut parer la menace (luft, interposition, capture) : vérifie la variante moteur.",
  };
}

export function detectExtraMotifs(move: Played, before: Chess, after: Chess): TacticalMotif[] {
  const motifs: TacticalMotif[] = [];
  for (const detector of [detectDiscoveredAttack, detectTrappedPiece, detectBackRank]) {
    try {
      const motif = detector(move, before, after);
      if (motif) motifs.push(motif);
    } catch {
      // A failing detector must neither mask the others nor interrupt the PGN analysis.
    }
  }
  return motifs;
}
