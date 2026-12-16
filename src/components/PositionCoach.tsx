import { getActiveLanguage, tr } from "../i18n";
import { useI18n } from "../hooks/useI18n";
import { L } from "../lib/hints/core";
import type { MoveDelta } from "../lib/galahadLife";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { isHeld, subscribeHold } from "../lib/press";
import { Chess, type Square } from "chess.js";
import { applyUci } from "../lib/exerciseSequence";
import { afterFirstMove } from "../lib/engineScore";
import { compareCandidate } from "../lib/exerciseCompare";
import { acquireEngine, type EngineLease } from "../lib/enginePool";
import { cacheEvaluation, getCachedEvaluation } from "../lib/evaluationCache";
import { concession, lineReplyExplanation, lineWalkthrough, replyThreatMarks, replyThreatens, scoreSentence, solutionExplanation, type ThreatMark } from "../lib/hints";
import type { CoachStyle } from "../lib/reviewSettings";
import { evaluateMoveClassification } from "../lib/exploration";
import type { DisplayClass, EngineEval, MoveClass, ReviewMove } from "../lib/types";
import { CoachBubble, opponentReaction, silentReaction, TypedText, toneForVerdict, typingDuration } from "./training/ExerciseFeedback";
import { spokenLines } from "../lib/speech";
import { useTablebase } from "../hooks/useTablebase";
import { tablebaseLines } from "../lib/tablebaseCoach";

/** For a PositionCoach that does not track the press: constant value, no re-render. */
const notHeld = () => false;

type Input = {
  fen: string;
  /** Lines computed by Stockfish (the best first). */
  lines: EngineEval[];
  /** Line open in the explorer, otherwise the best one is commented. */
  selected: number | null;
  /** Half-moves already played in the open line (0: starting position). */
  ply?: number;
  /** Move the player has just played on the board; `fen` is then the position after. `byOpponent` and `classification`: move of a Review game, whose verdict is already known. */
  played?: { fenBefore: string; uci: string; byOpponent?: boolean; classification?: MoveClass; previous?: { fenBefore: string; uci: string } } | null;
  /** Full line of the reply recorded in the Review: serves only to explain it (a mate it forces), `lines` keeps only its first move. */
  refutationPv?: string[];
  /** Player's side (the one at the bottom of the board): the other side's moves are commented in the third person. Default: the side to move, or the one that has just moved. */
  playerColor?: "w" | "b";
};

export type PositionCoachInfo = {
  index: number;
  /** Half-move of the line shown (0: starting position). */
  step: number;
  /** The move commented is the opponent's of the starting side to move. */
  opponentMoves: boolean;
  /** The move commented in `playedText` is the player's opponent's. */
  playedByOpponent: boolean;
  /** Mate announced after the move played, beyond one move (the text of `first` covers mate in 1). */
  mateIn: number | null;
  /** The move commented mates, or leaves a forced mate to whoever played it: a find that deserves the voice. */
  playedText: string | null;
  /** If the move played is worse than the best: score gap and best alternative. */
  gapText: string | null;
  /** The comparison with the best move is being computed: `gapText` may still arrive. */
  gapPending?: boolean;
  first: string | null;
  reply: string | null;
  /** First move of the commented line and the opponent's reply (arrows on the board). */
  moveUci: string | null;
  replyUci: string | null;
  /** The reply to the move played threatens nothing: it is only the likely one. */
  quietReply?: boolean;
  marks: ThreatMark[];
  /** Verdict of the move played (badge on the arrival square), as in the exercises. */
  verdict: MoveClass | null;
  /** Move that carries the badge (its arrival square). */
  verdictUci: string | null;
  /** Line walked through: tally of the computation at this half-move (material, then conclusion at the end of the line). */
  tally?: string[];
};

/** The coach's sentences are written from the point of view of the side that plays (“ta dame”, “tu gagnes”): they are flipped when that side is the opponent of the starting side to move. */
const SWAP: Record<string, string> = {
  ton: "son", son: "ton", ta: "sa", sa: "ta", tes: "ses", ses: "tes", "tu gagnes": "il gagne", "tu perds": "il perd", "pour toi": "pour lui", "tu cèdes": "il cède", "tu ouvres": "il ouvre", "tu renonces": "il renonce", "tu rejoues": "il rejoue", "Il répond": "Tu réponds", "Il reprend": "Tu reprends",
  your: "their", their: "your", Your: "Their", Their: "Your", "you win": "they win", "you lose": "they lose", "you give up": "they give up", "you open": "they open", "you recapture": "they recapture", "for you": "for them", "They reply": "You reply",
};
const swapPov = (text: string | null) => text && text.replace(/(?<![\p{L}])(ton|son|ta|sa|tes|ses|tu gagnes|tu perds|tu cèdes|tu ouvres|tu renonces|tu rejoues|pour toi|Il répond|Il reprend|your|their|Your|Their|you win|you lose|you give up|you open|you recapture|for you|They reply)(?![\p{L}])/gu, (word) => SWAP[word]);

/**
 * Explanations already established (from a few ms to several tens each): the Review prepares them for the whole game
 * after the analysis, and going back to a move or a line does not redo them. They are pure functions of the position.
 */
const KEPT_EXPLANATIONS = 1000;
function remembered<A extends unknown[], R>(compute: (...args: A) => R, keyOf: (...args: A) => string): (...args: A) => R {
  const known = new Map<string, R>();
  return (...args) => {
    const key = `${getActiveLanguage()}|${keyOf(...args)}`;
    if (known.has(key)) return known.get(key) as R;
    const value = compute(...args);
    if (known.size >= KEPT_EXPLANATIONS) known.delete(known.keys().next().value!);
    known.set(key, value);
    return value;
  };
}
const explain = remembered(solutionExplanation, (fen: string, uci: string, pv?: string[], neutral?: boolean, exchange?: string | null) => `${fen}|${uci}|${pv?.join(" ") ?? "-"}|${neutral}|${exchange ?? "-"}`);
const explainReply = remembered(lineReplyExplanation, (fen, uci, pv, captured) => `${fen}|${uci}|${pv?.join(" ") ?? "-"}|${captured ?? "-"}`);
const threatens = remembered(replyThreatens, (fen, uci, exchange) => `${fen}|${uci}|${exchange ?? "-"}`);
const threatMarks = remembered(replyThreatMarks, (fen, uci) => `${fen}|${uci}`);

/**
 * Coach inputs for a move of a Review game: the scores recorded by the analysis, with no new computation.
 */
export function reviewCoachInput(move: ReviewMove, depth: number, playerColor: "w" | "b", previous?: ReviewMove) {
  return {
    fen: move.fenAfter,
    playerColor,
    lines: [{ scoreCp: -move.evalAfterForMover, mate: move.evalAfterMate ?? null, depth, pv: move.refutationUci ? [move.refutationUci] : [] }],
    reference: { scoreCp: move.evalBefore, mate: move.evalBeforeMate ?? null, depth, pv: move.pv },
    selected: null,
    played: { fenBefore: move.fenBefore, uci: move.uci, byOpponent: move.color !== playerColor, classification: move.classification, previous: previous ? { fenBefore: previous.fenBefore, uci: previous.uci } : undefined },
    refutationPv: move.refutationPv,
  };
}

/** Evaluation of the position before the move played (reference of the comparison, as in the exercises). */
export function useReferenceEval(fenBefore: string | null, depth: number): EngineEval | null {
  const [result, setResult] = useState<{ fen: string; depth: number; evaluation: EngineEval } | null>(null);
  useEffect(() => {
    if (!fenBefore) return;
    let cancelled = false;
    let engine: EngineLease | null = null;
    void (async () => {
      try {
        // Same cache as the Review and the exploration: replaying a move that has already been commented does not restart Stockfish.
        let evaluation = getCachedEvaluation(fenBefore, depth);
        if (!evaluation) {
          engine = acquireEngine();
          evaluation = await engine.evaluate(fenBefore, depth, undefined, true);
          cacheEvaluation(fenBefore, depth, evaluation);
        }
        if (!cancelled) setResult({ fen: fenBefore, depth, evaluation });
      } catch {
        // No numerical comparison: the move's comment stays displayed.
      } finally {
        engine?.release();
      }
    })();
    return () => { cancelled = true; engine?.release(); };
  }, [fenBefore, depth]);
  return result && result.fen === fenBefore && result.depth === depth ? result.evaluation : null;
}

/** What Galahad says about a move of the game, in the first person of the player: the Review also uses it to prepare the voice of the next move. */
/** Square where the previous move captured (null if it took nothing). */
function capturedSquare(previous: { fenBefore: string; uci: string } | undefined): string | null {
  if (!previous) return null;
  const to = previous.uci.slice(2, 4);
  try { return new Chess(previous.fenBefore).get(to as Square) ? to : null; } catch { return null; }
}

/** “Pour capturer un pion : fourchette du cavalier, qui attaque…” becomes a real sentence: “… un pion. Le cavalier fait une fourchette : il attaque…”. */
export const forkSentence = (text: string | null, afterComma = false) => text
  && text.replace(new RegExp(`(?: : | ; ${afterComma ? "|, " : ""})fourchette (du|de la) ([a-zé]+), qui attaque `, "g"), (_, article: string, piece: string) => `. ${article === "du" ? "Le" : "La"} ${piece} fait une fourchette : ${article === "du" ? "il" : "elle"} attaque `)
    .replace(new RegExp(`(?:: | ; ${afterComma ? "|, " : ""})fork by the ([a-z]+), attacking `, "g"), (_, piece: string) => `. The ${piece} makes a fork: it attacks `);

/**
 * The “… possible” theme (discovered attack, fork, pin…) that the comment on the move played has already said is not repeated
 * in the explanation of the best move: “Cc5 : attaque à la découverte possible. Met…” becomes “Cc5. Met…”.
 */
export function withoutRepeatedMotif(text: string | null, said: string | null): string | null {
  if (!text || !said) return text;
  const spoken = said.toLowerCase();
  const drop = (all: string, motif: string) => spoken.includes(motif.trim().toLowerCase()) ? "" : all;
  // French: “attaque à la découverte possible”; English: “possible discovered attack”.
  return text.replace(/\s*[:,]\s*([^.,:;]*?\s+possible)(?=\s*[.;,]|$)/i, drop).replace(/\s*[:,]\s*(possible\s+[^.,:;]+)/i, drop)
    // A whole sentence already said (“Fg3 : met son fou à l'abri de ton pion.” after “Met son fou à l'abri de ton pion.”) is reduced to the name of the move.
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => { const m = /^(\S+?)\s*[:,]\s+(.+?)\.?$/.exec(sentence); return m && m[2].length >= 10 && spoken.includes(m[2].toLowerCase()) ? `${m[1]}.` : sentence; })
    .join(" ");
}

/**
 * “d5 : menace son pion e4.” becomes “Menace son pion e4.”: the move can already be read next to the arrows, in the move list and on the board,
 * so the bubble only says what it does. A move with nothing else to say than a check keeps “Échec.”.
 */
const LEADING_SAN = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)([+#]?)(?=[\s:.,;]|$)\s*(?:: ?)?/;
const FRENCH_THIRD_PERSON: Record<string, string> = { capturer: "capture", échanger: "échange", reprendre: "reprend", poursuivre: "poursuit" };
export function withoutMove(text: string | null): string | null {
  if (!text) return text;
  const match = LEADING_SAN.exec(text);
  if (!match) return text;
  // “Cxb2. Le cavalier fait une fourchette…”: the full stop that followed the move must not stay at the head of the sentence.
  const rest = text.slice(match[0].length).replace(/^\.\s*$/, "").replace(/^\.\s+/, "");
  if (!rest) return match[1] === "+" ? L("Échec.", "Check.") : "";
  // Without the move in front, “pour capturer un pion” no longer makes sense: “Capture un pion.”, “Échange les cavaliers.”, “Reprend le pion.”, “Poursuit l’échange en b5.”.
  const verb = rest.replace(/^pour (capturer|échanger|reprendre|poursuivre) /i, (_, v: string) => `${FRENCH_THIRD_PERSON[v.toLowerCase()]} `)
    .replace(/^to (capture|trade|win back|continue) /i, (_, v: string) => `${v.toLowerCase().replace(/^\w+/, "$&s")} `);
  return verb[0].toUpperCase() + verb.slice(1);
}

export function playedMoveText(fenBefore: string, uci: string, byOpponent: boolean, previous?: { fenBefore: string; uci: string }): string | null {
  const text = explain(fenBefore, uci, undefined, true, capturedSquare(previous));
  return withoutMove(forkSentence(byOpponent ? swapPov(text) : text));
}

/** Galahad's comment for the move of the displayed variation, then for the next reply. */
/**
 * Summary of a line, half-move by half-move: the same for all half-moves of the line, but slow to establish
 * (~200 ms in development); kept so that browsing the variation (or holding → pressed) does not redo it at every step.
 */
const walkthroughs = new Map<string, ReturnType<typeof lineWalkthrough>>();
function cachedWalkthrough(fen: string, pv: string[], scoreCp: number, options: { opponentFirst: boolean; anyLine: boolean }) {
  const key = `${getActiveLanguage()}|${fen}|${pv.join(" ")}|${scoreCp}|${options.opponentFirst}|${options.anyLine}`;
  if (!walkthroughs.has(key)) {
    if (walkthroughs.size >= 30) walkthroughs.delete(walkthroughs.keys().next().value!);
    walkthroughs.set(key, lineWalkthrough(fen, pv, scoreCp, options));
  }
  return walkthroughs.get(key) ?? null;
}

type CoachInput = Input & { reference?: EngineEval | null };

export function usePositionCoach({ fen, lines, selected, ply = 0, played, reference, playerColor, refutationPv }: CoachInput): PositionCoachInfo | null {
  // `language`: the comment is written in the active language, it must be redone when it changes.
  const { language } = useI18n();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => coachInfoFor({ fen, lines, selected, ply, played, reference, playerColor, refutationPv }), [fen, lines, selected, ply, played, reference, playerColor, refutationPv, language]);
}

/**
 * What Galahad says about the position (without the refutation of the tempting move, which requires Stockfish).
 * Costly explanations are kept: the Review prepares them for the whole game (`prepareReviewCoach`).
 */
export function coachInfoFor({ fen, lines, selected, ply = 0, played, reference, playerColor, refutationPv }: CoachInput): PositionCoachInfo | null {
  const index = selected !== null && lines[selected] ? selected : 0;
  const line = lines[index];
  {
    const pv = line?.pv;
    const playedByOpponent = !!played?.byOpponent;
    let playedText = played ? playedMoveText(played.fenBefore, played.uci, playedByOpponent, played.previous) : null;
    const mate = played ? lines[0]?.mate : null;
    const mateIn = mate != null && mate > 1 ? mate : null;
    // Same comparison as the exercises: `lines[0]` is the score of the side to move after the move played.
    let gapText: string | null = null;
    let verdict: MoveClass | null = played?.classification ?? null;
    let verdictUci: string | null = null;
    const quietReply = played && pv?.[0] ? !threatens(fen, pv[0], capturedSquare(played)) : undefined;
    if (played && reference && reference.pv[0] && lines[0]) {
      verdict = played.classification ?? evaluateMoveClassification(reference, lines[0], played.uci, played.fenBefore).classification;
      verdictUci = played.uci;
      const comparison = compareCandidate(reference, lines[0], played.uci, null);
      // A theory, excellent or simply good move is not mentioned again: a gap of a few centipawns teaches nothing (chess.com does not do it either).
      const faulty = verdict === "inaccuracy" || verdict === "mistake" || verdict === "blunder";
      if (faulty && !comparison.isBest && !comparison.mateInvolved && comparison.lossCp > 0) {
        // The best move is written from the player's point of view (the text is flipped further down for the opponent): the move played, already flipped, is put back into that point of view for the comparison.
        const best = withoutRepeatedMotif(explain(played.fenBefore, reference.pv[0], reference.pv, true), playedByOpponent ? swapPov(playedText) : playedText);
        gapText = `${best ? `${BEST_MOVE_LABEL()}${afterLabel(best)}\n` : ""}${scoreSentence({ playedCp: comparison.candidateForMover, bestCp: reference.scoreCp })}`;
        if (playedByOpponent) gapText = swapPov(gapText);
      }
    }
    if (!pv?.length) return playedText !== null ? { index, step: 0, opponentMoves: false, playedByOpponent, mateIn, playedText, gapText, first: null, reply: null, moveUci: null, replyUci: null, marks: [], verdict, verdictUci } : null;
    // Variation worse than the best: the line scores (side to move's point of view) directly give the gap.
    if (!played && index > 0 && lines[0]?.pv[0] && lines[0].mate === null && line.mate === null && lines[0].scoreCp > line.scoreCp) {
      const best = explain(fen, lines[0].pv[0], lines[0].pv, true);
      gapText = `${best ? `${BEST_MOVE_LABEL()}${afterLabel(best)}\n` : ""}${scoreSentence({ playedCp: line.scoreCp, bestCp: lines[0].scoreCp })}`;
    }
    // First move of a variation (engine's or played by the player): verdict relative to the best line (the line's score is that of the side to move).
    if (!played && selected !== null && line.depth > 0 && ply === 1 && lines[0]?.pv[0]) {
      const after = { ...line, ...afterFirstMove(line) };
      verdict = evaluateMoveClassification(lines[0], after, pv[0], fen).classification;
      verdictUci = pv[0];
    }
    // Variation walked through: we comment on the move that has just been played (half-move `step`).
    const step = selected !== null && ply > 0 ? Math.min(ply, pv.length) : 0;
    const moveIndex = Math.max(0, step - 1);
    let opponentMoves = false;
    let first: string | null = null;
    let reply: string | null = null;
    let marks: ThreatMark[] = [];
    let moveUci: string | null = null;
    let replyUci: string | null = null;
    let tally: string[] = [];
    try {
      const chess = new Chess(fen);
      let previous: ReturnType<typeof applyUci> = null;
      for (let i = 0; i < moveIndex; i++) {
        previous = applyUci(chess, pv[i]);
        if (!previous) return null;
      }
      // A recapture ends an exchange: it wins nothing, the line must not announce it as a gain.
      const recapture = !!previous?.captured && previous.to === pv[moveIndex].slice(2, 4);
      const explained = played && moveIndex === 0 && refutationPv?.[0] === pv[0] ? refutationPv : pv.slice(moveIndex);
      first = explain(chess.fen(), pv[moveIndex], recapture ? undefined : explained, index !== 0 || step > 0 || !!played);
      // Move of the opponent of the starting side to move: the text is flipped to stay in the first person of the player.
      const rootTurn = fen.split(" ")[1] === "b" ? "b" : "w";
      const mover = moveIndex % 2 === 0 ? rootTurn : rootTurn === "w" ? "b" : "w";
      const player = playerColor ?? (played ? (rootTurn === "w" ? "b" : "w") : rootTurn);
      opponentMoves = mover !== player;
      // Thinking aloud: the mate is read in the move itself, the tally and the comparison in centipawns do not apply to it.
      if (step > 0 && line.mate === null) {
        const steps = cachedWalkthrough(fen, pv, rootTurn === player ? line.scoreCp : -line.scoreCp, { opponentFirst: rootTurn !== player, anyLine: index !== 0 });
        tally = steps?.[moveIndex]?.tally ?? [];
        // Last move of the variation that the computation did not cover (shortened line or a single move): the bubble still says that the line stops there.
        if (!tally.length && step === pv.length && !steps?.[moveIndex]) tally = [steps?.at(-1)?.tally.find((text) => /^(Fin de la ligne|End of the line)/.test(text)) ?? L("Fin de la ligne.", "End of the line.")];
      }
      const commented = applyUci(chess, pv[moveIndex]);
      // In the variation walked through, the reply arrives at the next half-move: no need to announce it.
      if (commented && pv.length > moveIndex + 1 && step === 0) {
        reply = explainReply(chess.fen(), pv[moveIndex + 1], pv.slice(moveIndex + 1), commented.captured);
        if (opponentMoves) reply = swapPov(reply);
        marks = reply ? threatMarks(chess.fen(), pv[moveIndex + 1]) : [];
      }
      // On the board: at the start the commented move then the reply; in the variation, only what follows (the move is already played).
      moveUci = step === 0 ? pv[0] : null;
      replyUci = reply ? pv[moveIndex + 1] : null;
    } catch {
      first = null;
    }
    // Opponent's mistake: the card first says what it offers (“Tu peux maintenant gagner un fou.”), not the purpose of the move made.
    if (playedByOpponent && step === 0 && index === 0 && (verdict === "inaccuracy" || verdict === "mistake" || verdict === "blunder")) {
      playedText = concession(fen, pv) ?? playedText;
    }
    if (opponentMoves) first = swapPov(first);
    if (opponentMoves && !played) gapText = swapPov(gapText);
    if (step > 1) gapText = null;
    // Beyond the first move, the variation is the engine's main line: its moves are its best moves.
    if (!first && playedText === null) return null;
    return { index, step, opponentMoves, playedByOpponent, mateIn, playedText, gapText, gapPending: Boolean(played) && reference === null, first, reply, moveUci, replyUci, quietReply, marks, verdict: step > 1 ? "best" : verdict, verdictUci: step > 1 ? pv[step - 1] : verdictUci, tally };
  }
}

/**
 * Prepares, while the browser has nothing else to do, what Galahad will say about each move of the game,
 * starting from the displayed move: changing move then finds its explanations ready. `done` is called once everything is ready.
 * Returns a way to stop everything.
 */
export function prepareReviewCoach(moves: ReviewMove[], from: number, depth: number, playerColor: "w" | "b", done?: () => void): () => void {
  // From the displayed move towards the end, then towards the start: we move forward more often than back.
  const order = [...moves.slice(Math.max(0, from)), ...moves.slice(0, Math.max(0, from)).reverse()];
  let next = 0;
  let handle = 0;
  const idle = typeof requestIdleCallback === "function";
  const schedule = () => { handle = idle ? requestIdleCallback(work, { timeout: 2000 }) : window.setTimeout(() => work(null), 30); };
  function work(deadline: IdleDeadline | null) {
    const until = performance.now() + 12;
    while (next < order.length && (deadline ? deadline.timeRemaining() > 4 : performance.now() < until)) {
      const move = order[next++];
      coachInfoFor(reviewCoachInput(move, depth, playerColor, moves[moves.indexOf(move) - 1]));
    }
    if (next < order.length) schedule();
    else done?.();
  }
  schedule();
  return () => { if (idle) cancelIdleCallback(handle); else window.clearTimeout(handle); };
}

/** After your move: the reply that punishes a mistake, or the threat that follows. After an opponent's move, nothing: your best reply will be shown at your next move if you deviate. */
function followUpLine({ first, playedByOpponent, mateIn, verdict, quietReply }: PositionCoachInfo): string | null {
  if (playedByOpponent) return null;
  // A quiet reply with no motive (“a3.”) says nothing: announced as the reply, it would make the move look like an inexplicable blunder. The best move and the score follow.
  if (first && !withoutMove(first)) return null;
  const punished = verdict === "inaccuracy" || verdict === "mistake" || verdict === "blunder";
  const label = punished ? L("Mais l’adversaire peut répondre : ", "But the opponent can reply: ") : quietReply ? L("Réponse probable : ", "Likely reply: ") : L("Menace de l’adversaire : ", "The opponent threatens: ");
  return first ? `${label}${afterLabel(first)}${mateIn && !/mat en|mate in/.test(first) ? L(` (mat en ${mateIn})`, ` (mate in ${mateIn})`) : ""}` : null;
}
/** Label of the best alternative, in the active language (the line is found again by its start, see `bestMoveLine`). */
const BEST_MOVE_LABEL = () => L("Meilleur coup : ", "Best move: ");
const bestMoveLine = (gapText: string | null | undefined) => gapText?.split("\n").find((line) => line.startsWith("Meilleur coup") || line.startsWith("Best move"));

/** A move that mates: Galahad keeps quiet (the sound of the mate must be heard); the written bubble says it. */
const MATE_ANNOUNCE = /(?:^|: )(?:échec et mat|checkmate)\.?$/i;
export const isMateText = (text: string): boolean => MATE_ANNOUNCE.test(text);

/** What Galahad will say aloud about a move of the game: the bubble, then what follows. */
export function playedSpeech(info: PositionCoachInfo, _badge?: DisplayClass | null): string[] {
  if (info.playedText === null || isMateText(info.playedText)) return [];
  const tail = info.gapPending ? "" : spokenLines(followUpLine(info), bestMoveLine(info.gapText));
  return [info.playedText, tail].filter(Boolean);
}

/** Galahad writes his lines one after the other: the comment, then the small lines. `note` (the motif) comes last. */
/** `scoreCount`: number of score lines at the end of the list (hidden on a small phone, where the bubble lacks room). */
function TypedLines({ lines, note, scoreCount = 0, lead, delta }: { lines: string[]; note?: string | null; scoreCount?: number; lead?: string | null; delta?: MoveDelta | null }) {
  // A move with nothing to say (empty title) does not write an empty line; its variation badge stays, alone.
  const items = [...lines.map((line, i) => ({ line, className: i === 0 ? "coach-step-body" : i >= lines.length - scoreCount ? "coach-engine coach-score" : "coach-engine" })), ...(note ? [{ line: note, className: "coach-note-extra" }] : [])].filter((item) => item.line !== "" || delta);
  let written = lead ? lead.length : 0;
  const typed = (item: (typeof items)[number], index: number) => {
    const delay = typingDuration(written);
    written += item.line.length;
    // The variation badge is placed after the title (the first line), once it is written.
    const badge = index === 0 && delta ? <span className="coach-delta" data-kind={delta.kind} title={L("Variation de l’évaluation pour ce coup", "Evaluation change for this move")}>{delta.text}</span> : undefined;
    return <TypedText key={index} className={item.className} text={item.line} delay={delay} after={badge} />;
  };
  return <>{lead && <TypedText key="lead" className="coach-opening" text={lead} delay={0} />}{items.map(typed)}</>;
}

/** Behind a “Meilleur coup :” label, the first “:” of the explanation becomes a comma: no two colons in a row. */
const afterLabel = (text: string) => forkSentence(text.replace(/ : |: /, ", "), true) ?? text;

/** Galahad (avatar and training bubbles) commenting on the analysed position. */
/** `badge`: displayed class of the commented game move (“Théorique”, “Manqué”…), whose colour Galahad takes. */
/** `muted`: Galahad writes without speaking (he speaks when it goes back to false). */
/** `muteWhileHeld`: he also keeps quiet while a navigation button is held down (local subscription: the Review does not re-render on press). */
export default function PositionCoach({ info, coachStyle, white, thinking = false, badge = null, motif = null, muted = false, muteWhileHeld = false, idle = false, opening = null, tablebase = null, delta = null, silent = false, prompt = null }: { info: PositionCoachInfo | null; coachStyle: CoachStyle; white: boolean; thinking?: boolean; badge?: DisplayClass | null; motif?: string | null; muted?: boolean; muteWhileHeld?: boolean; /** Nothing to comment yet (before the first move): Galahad is placed, avatar alone. */ idle?: boolean; /** Name of the recognised opening, announced at the head of the bubble. */ opening?: string | null; /** Position (before the commented move, if there is one) to which Galahad adds the verdict of the endgame tablebases; `playedUci`: the move played from it. */ tablebase?: { fen: string; playedUci?: string | null } | null; /** Change in the evaluation of the commented move, as a badge next to the title. */ delta?: MoveDelta | null; /** The opponent's moves are not commented (setting): on one of them, Galahad stays without a word and reacts only to their blunder (delighted). */ silent?: boolean; /** Without a comment, an invitation written in the bubble (“Masquer les coups”: play your move). */ prompt?: string | null }) {
  const held = useSyncExternalStore(subscribeHold, muteWhileHeld ? isHeld : notHeld);
  // Only at the root: browsing a variation changes the position.
  const tablebaseResult = useTablebase(info && info.step === 0 ? tablebase?.fen ?? null : null);
  const tablebaseText = tablebase ? tablebaseLines(tablebaseResult, tablebase.fen, tablebase.playedUci) : [];
  if (!info) return thinking || idle || prompt ? <div className="coach-chat position-coach" role="log" aria-live="polite" aria-label={tr("position.coachLog")}><CoachBubble key="coach" typing={thinking} bare={idle && !thinking && !prompt} keepSize avatarStyle={coachStyle} white={white}>{prompt && <TypedText className="coach-step-body" text={prompt} delay={0} />}</CoachBubble></div> : null;
  const { opponentMoves, playedText, gapText, gapPending, first, reply, verdict, tally = [] } = info;
  // The opponent's move is read from my point of view: their mistake delights Galahad, their good move leaves him neutral.
  // Its class therefore does not tint Galahad (an opposing blunder does not make him red): only the tone (green / neutral) colours him.
  // The displayed move is the opponent's: the one just played, or a half-move of the variation walked through.
  const opponentMoved = playedText !== null ? info.playedByOpponent : info.step > 0 && opponentMoves;
  const mute = silent && opponentMoved;
  const reaction = opponentMoved ? mute ? silentReaction(verdict) : opponentReaction(verdict) : null;
  const tone = reaction?.tone ?? toneForVerdict(verdict);
  const gapLines = gapText?.split("\n") ?? [];
  const followUp = followUpLine(info);
  const bestLine = bestMoveLine(gapText);
  // The score (already on the evaluation bar and in the variations) is not repeated in the bubble of the move played: it says what happened, then the best move.
  const bestLines = bestLine ? [bestLine] : [];
  const scoreLines = gapLines.filter((line) => line !== bestLine);
  // Read in the order of the bubble: the reply, then the best move.
  const playedTail = gapPending ? undefined : spokenLines(followUp, bestLine) || undefined;
  // The text is always written; the voice is kept for mistakes, finds and mates (suffered or given).
  const speaks = !muted && !held;
  const replyLine = reply && !opponentMoves ? reply.replace(/^Réponse : /, "L’adversaire : ").replace(/^Reply: /, "The opponent: ") : null;
  // Nothing is played (commented move = the one the arrows show): “e4 : …” would read like a move already made.
  // In the variation walked through, the move is already played (and read in the move list): the bubble only says what it does.
  const proposal = first && info.step === 0 ? `${opponentMoves ? L("Stockfish prévoit", "Stockfish expects") :L("Stockfish propose", "Stockfish suggests")} ${first}`
 : withoutMove(first);
  return (
    <div className="coach-chat position-coach" role="log" aria-live="polite" aria-label={tr("position.coachLog")}>
      {playedText !== null && (
        <CoachBubble key="coach" silent={mute} tone={tone} verdict={reaction ? undefined : badge ?? verdict} avatarStyle={coachStyle} white={white} mood={reaction?.mood} speech={speaks && !mute && playedText && !isMateText(playedText) ? playedText : undefined} lateSpeech={speaks && !mute && !isMateText(playedText) ? playedTail : undefined} remember>
          <TypedLines lead={opening} lines={[playedText, ...tablebaseText, ...(followUp ? [followUp] : []), ...bestLines]} note={motif} delta={delta} />
        </CoachBubble>
      )}
      {proposal !== null && playedText === null && (
        <CoachBubble key="coach" silent={mute} tone={tone} verdict={reaction ? undefined : verdict} avatarStyle={coachStyle} white={white} mood={reaction?.mood ?? (verdict ? undefined : "hint")} speech={speaks && !mute ? spokenLines(proposal, replyLine) : undefined} remember>
          <TypedLines lead={opening} lines={[proposal,...tablebaseText, ...bestLines, ...(replyLine ? [replyLine] : []), ...tally, ...scoreLines]} scoreCount={scoreLines.length} />
        </CoachBubble>
      )}
    </div>
  );
}
