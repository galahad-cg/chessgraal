import { Chess, type Square } from "chess.js";
import { replyThreatMarks } from "./hints";
import { findDiscoveredAttack } from "./tacticalExtra";
import { PIECE_NAMES } from "./pieceInfo";

/**
 * A tactic to draw: the move that creates it, the position once this move is played, the square of the acting piece
 * (`from`, its arrival) and the arrows to draw (UCI moves: attacks of a fork, line of a pin or skewer).
 */
export type TacticIllustration = { uci: string; fen: string; san: string; captured: boolean; from: string; arrows: string[] };

/** A move the bubble can talk about: the position where it is played and the move. */
export type TacticContext = { fen: string; uci: string };

/** « The knight forks » or « fork by the knight »: the piece named by the sentence. */
const FORK_PHRASE = /(?:\b(?:le|la) ([a-zé]+) fait une fourchette|fourchette (?:du|de la) ([a-zé]+)|\bthe ([a-z]+) makes a fork|fork by the ([a-z]+))/i;

/** « the bishop c6 is pinned », « the rook a1, pinned by… » or « the queen d7 must move aside »: the square of the pinned or to-be-moved piece. */
const LINE_PHRASE = /\b([a-h][1-8]),? (?:est |is )?(?:clou[ée]|pinned)|\b([a-h][1-8]) (?:doit (?:prendre ou )?s’écarter|must (?:capture or )?move away)/i;

const ENGLISH_NAMES: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

/** Joue `uci` depuis `fen` ;
 `null` if the move is not playable. */
function play(fen: string, uci: string) {
  try {
    const game = new Chess(fen);
    const played = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { game, played };
  } catch {
    return null;
  }
}

/**
 * Drawing of the fork `line` talks about: among the bubble's possible moves (move played, best move, reply),
 * the one whose fork is made by the named piece and aims at the cited squares. `null` if none matches.
 */
export function forkIllustration(line: string, contexts: TacticContext[]): TacticIllustration | null {
  const phrase = FORK_PHRASE.exec(line);
  if (!phrase) return null;
  const name = (phrase[1] ?? phrase[2] ?? phrase[3] ?? phrase[4]).toLowerCase();
  const sentence = line.slice(phrase.index).split(/\.(?:\s|$)| ; /)[0];
  const named = sentence.match(/\b[a-h][1-8]\b/g) ?? [];
  for (const { fen, uci } of contexts) {
    try {
      const marks = replyThreatMarks(fen, uci).filter((mark) => !mark.kind);
      const targets = [...new Set(marks.map((mark) => mark.square))];
      if (targets.length < 2) continue;
      const mover = new Chess(fen).get(uci.slice(0, 2) as Square);
      if (!mover || (PIECE_NAMES[mover.type] !== name && ENGLISH_NAMES[mover.type] !== name)) continue;
      if (!named.every((square) => targets.includes(square))) continue;
      const result = play(fen, uci);
      if (!result) continue;
      const from = uci.slice(2, 4);
      return { uci, fen: result.game.fen(), san: result.played.san, captured: Boolean(result.played.captured), from, arrows: targets.map((square) => from + square) };
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Drawing of the pin or skewer `line` talks about: arrow from the pinning piece to the pinned piece (or the one to be moved),
 * then from this one to the piece aimed at behind (king included). `null` if the sentence does not name a piece of such a line.
 */
export function lineIllustration(line: string, contexts: TacticContext[]): TacticIllustration | null {
  const phrase = LINE_PHRASE.exec(line);
  if (!phrase) return null;
  const front = phrase[1] ?? phrase[2];
  for (const { fen, uci } of contexts) {
    try {
      const marks = replyThreatMarks(fen, uci).filter((mark) => mark.kind);
      const pin = marks.find((mark) => mark.kind === "pin" && mark.square === front);
      const anchors = marks.filter((mark) => mark.kind === "anchor" && mark.from === front);
      if (!pin || !anchors.length) continue;
      const result = play(fen, uci);
      if (!result) continue;
      const arrows = [pin.from + front, ...anchors.map((anchor) => front + anchor.square)];
      // The pinning piece may have moved with this move: without it, the arrow would start from an empty square.
      if (!arrows.every((arrow) => result.game.get(arrow.slice(0, 2) as Square))) continue;
      return { uci, fen: result.game.fen(), san: result.played.san, captured: Boolean(result.played.captured), from: pin.from, arrows };
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Drawing of the discovered attack or check: the move of the piece that steps aside, then the unmasked line
 * (from the rook, bishop or queen to the target piece, or to the king). `null` if no move of the bubble creates one.
 */
export function discoveryIllustration(line: string, contexts: TacticContext[]): TacticIllustration | null {
  const wantsCheck = /échec à la découverte|discovered check/i.test(line) && !/attaque à la découverte|discovered attack/i.test(line);
  for (const { fen, uci } of contexts) {
    try {
      const result = play(fen, uci);
      if (!result) continue;
      const { game, played } = result;
      const to = uci.slice(2, 4);
      const attack = findDiscoveredAttack(played.color, uci.slice(0, 2), to, new Chess(fen), game);
      let king: Square | null = null;
      for (const row of game.board()) for (const piece of row) if (piece?.type === "k" && piece.color !== played.color) king = piece.square;
      const checkers = king && game.inCheck() ? (game.attackers(king, played.color) as Square[]).filter((square) => square !== to) : [];
      const lines = wantsCheck
        ? [...checkers.map((square) => square + king), ...(attack ? [attack.slider + attack.target] : [])]
        : [...(attack ? [attack.slider + attack.target] : []), ...checkers.map((square) => square + king)];
      if (!lines.length) continue;
      return { uci, fen: game.fen(), san: played.san, captured: Boolean(played.captured), from: lines[0].slice(0, 2), arrows: [uci, lines[0]] };
    } catch {
      continue;
    }
  }
  return null;
}

/** Drawing of the glossary term the bubble has just opened (fork, pin, skewer, discovery); `null` for other terms. */
export function tacticIllustration(term: string, line: string, contexts: TacticContext[]): TacticIllustration | null {
  if (term === "Fourchette") return forkIllustration(line, contexts);
  if (term === "Clouage" || term === "Enfilade") return lineIllustration(line, contexts);
  if (term === "Attaque à la découverte") return discoveryIllustration(line, contexts);
  return null;
}
