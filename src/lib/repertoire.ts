/**
 * Opening repertoire drawn from the player's analysed games: for each position where it is their turn, the move they play
 * most often, provided it is good (positions where they clearly lose are set aside), with the most frequent opposing reply.
 * Each position is an engine-free exercise (the expected move is known) with its spaced reviews.
 * Pure logic, except the storage at the end of the module.
 */
import { Chess } from "chess.js";
import { scheduleNext, isDue, type AdaptiveEntry, type AttemptOutcome, type Difficulty } from "./adaptive";
import type { AnalysisInput, PlayerGameSample } from "./diagnostic";
import { latestMisses, REVIEW_SHARE, scatter } from "./missedExercises";
import { openingName, matchOpening, fenPositionKey, type OpeningTable } from "./openings";
import { readStoredJson } from "./storageSafety";
import { L } from "./hints/core";
import type { ReviewMove } from "./types";

export const REPERTOIRE_STORAGE_KEY = "chessgraal-repertoire-v1";
export const REPERTOIRE_SESSION_SIZE = 8;
/** The first 12 moves of each side. */
export const REPERTOIRE_MAX_PLY = 24;
/** A position enters the repertoire only if it appeared in at least two games: once is chance. */
export const REPERTOIRE_MIN_GAMES = 2;
/** Average loss (centipawns) from which your usual move is replaced by the engine's. */
export const REPERTOIRE_DOUBT_CP = 100;
/** Moves to replay in a row in the same exercise. */
const MAX_CHAIN = 3;
const MAX_LOG = 200;

export type RepertoireColor = "w" | "b";
export type RepertoireGame = { color: RepertoireColor; moves: ReviewMove[] };

export type RepertoireLine = {
  /** `colour:position`: tracking identifier (the position where you must play). */
  id: string;
  color: RepertoireColor;
  fen: string;
  /** Last opposing move before the position (UCI), or null at White's first move. */
  setupUci: string | null;
  /** Moves to play: yours, the most frequent opposing reply, yours, etc. Always ends with a move of yours. */
  pv: string[];
  /** Opening (family, in French) of the games that go through here, or null. */
  opening: string | null;
  /** Number of games that went through this position. */
  games: number;
  /** Move number: the smaller it is, the earlier the position is in the opening. */
  moveNumber: number;
  level: Difficulty;
  /** Other moves you played here, or null. */
  note: string | null;
  /** Always null: the repertoire keeps only the good moves. Field kept for the exercises already in progress. */
  fix: { played: string; lossCp: number } | null;
};

/** What the exercise keeps from the original line (read by `ExercisePanel`). */
export type RepertoireInfo = Pick<RepertoireLine, "id" | "color" | "opening" | "setupUci" | "level" | "note" | "fix">;

export type RepertoireLogEntry = { id: string; ok: boolean; at: string };
export type RepertoireState = { version: 1; entries: Record<string, AdaptiveEntry>; log: RepertoireLogEntry[] };


/* ------------------------------------------------------------------ construction from the games */

type Edge = { uci: string; san: string; count: number; lossSum: number; bestUci?: string; bestSan?: string; toKey: string };
type Node = { key: string; fen: string; color: RepertoireColor; visits: number; edges: Map<string, Edge>; incoming: string | null; openings: Map<string, number>; moveNumber: number };

/** Latest analysis of each of the player's games, with its colour. */
export function repertoireGames(analyses: AnalysisInput[], samples: PlayerGameSample[]): RepertoireGame[] {
  const latest = new Map<string, AnalysisInput>();
  for (const analysis of analyses) {
    const current = latest.get(analysis.gameId);
    if (!current || Date.parse(analysis.createdAt) > Date.parse(current.createdAt)) latest.set(analysis.gameId, analysis);
  }
  const games: RepertoireGame[] = [];
  for (const sample of samples) {
    const analysis = latest.get(sample.gameId);
    if (analysis) games.push({ color: sample.color, moves: analysis.review.moves });
  }
  return games;
}

function pickEdge(node: Node): Edge | null {
  let best: Edge | null = null;
  for (const edge of node.edges.values()) {
    const average = edge.lossSum / edge.count;
    if (!best || edge.count > best.count || (edge.count === best.count && average < best.lossSum / best.count)) best = edge;
  }
  return best;
}

/**
 * The repertoire move at this position: the most played. Null when it loses `REPERTOIRE_DOUBT_CP` on average:
 * the repertoire replays only the good moves, not the bad habits (those are worked on in “Openings”).
 */
function chosenMove(node: Node): { uci: string; san: string; edge: Edge } | null {
  const edge = pickEdge(node);
  if (!edge || edge.lossSum / edge.count >= REPERTOIRE_DOUBT_CP) return null;
  return { uci: edge.uci, san: edge.san, edge };
}

const levelOf = (moveNumber: number): Difficulty => (moveNumber <= 4 ? 1 : moveNumber <= 8 ? 2 : 3);

/** The player's positions (given colour) taken up by at least `REPERTOIRE_MIN_GAMES` games, with the move to play there. */
export function buildRepertoire(games: RepertoireGame[], color: RepertoireColor, table: OpeningTable | null = null): RepertoireLine[] {
  const nodes = new Map<string, Node>();
  for (const game of games) {
    if (game.color !== color) continue;
    const book = table ? matchOpening(game.moves.map((move) => move.fenAfter), table) : null;
    const opening = book ? openingName(book.name.split(": ")[0]) : null;
    game.moves.forEach((move, index) => {
      if (move.ply > REPERTOIRE_MAX_PLY) return;
      const key = fenPositionKey(move.fenBefore);
      let node = nodes.get(key);
      if (!node) {
        node = { key, fen: move.fenBefore, color: move.color, visits: 0, edges: new Map(), incoming: index > 0 ? game.moves[index - 1].uci : null, openings: new Map(), moveNumber: move.moveNumber };
        nodes.set(key, node);
      }
      node.visits += 1;
      if (opening) node.openings.set(opening, (node.openings.get(opening) ?? 0) + 1);
      const edge = node.edges.get(move.uci) ?? { uci: move.uci, san: move.san, count: 0, lossSum: 0, toKey: fenPositionKey(move.fenAfter) };
      edge.count += 1;
      if (move.color === color) {
        edge.lossSum += Math.max(0, move.cpLoss);
        if (move.bestUci && move.bestSan) { edge.bestUci = move.bestUci; edge.bestSan = move.bestSan; }
      }
      node.edges.set(move.uci, edge);
    });
  }

  const usable = (node: Node | undefined): node is Node => !!node && node.color === color && node.visits >= REPERTOIRE_MIN_GAMES;
  const lines: RepertoireLine[] = [];
  for (const node of nodes.values()) {
    if (!usable(node)) continue;
    const first = chosenMove(node);
    if (!first) continue;
    const pv = [first.uci];
    let current = first;
    // After your move, the most frequent opposing reply, then your next move if the position is also in the repertoire.
    while (pv.length < MAX_CHAIN * 2 - 1) {
      const reply = nodes.get(current.edge.toKey);
      const replyEdge = reply ? pickEdge(reply) : null;
      const next = replyEdge ? nodes.get(replyEdge.toKey) : undefined;
      if (!replyEdge || !usable(next)) break;
      const nextMove = chosenMove(next);
      if (!nextMove) break;
      pv.push(replyEdge.uci, nextMove.uci);
      current = nextMove;
    }
    const others = [...node.edges.values()].filter((edge) => edge.uci !== first.edge.uci && edge.uci !== first.uci).sort((a, b) => b.count - a.count);
    const alsoPlayed = others.slice(0, 3).map((edge) => edge.san).join(", ");
    const note = others.length ? L(`Ici tu as aussi joué ${alsoPlayed}.`, `Here you have also played ${alsoPlayed}.`) : null;
    const opening = [...node.openings.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    lines.push({
      id: `${color}:${node.key}`,
      color,
      fen: node.fen,
      setupUci: node.incoming,
      pv,
      opening,
      games: node.visits,
      moveNumber: node.moveNumber,
      level: levelOf(node.moveNumber),
      note,
      fix: null,
    });
  }
  return lines.sort((a, b) => a.moveNumber - b.moveNumber || b.games - a.games);
}

/** Playable exercise: the position, then the expected line (without an engine). */
export function repertoireToMove(line: RepertoireLine): ReviewMove | null {
  try {
    const first = new Chess(line.fen).move({ from: line.pv[0].slice(0, 2), to: line.pv[0].slice(2, 4), promotion: line.pv[0][4] });
    return {
      ply: 1,
      moveNumber: line.moveNumber,
      color: line.color,
      san: first.san,
      uci: `repertoire-${line.id}`,
      fenBefore: line.fen,
      fenAfter: line.fen,
      evalBefore: 0,
      evalBeforeMate: null,
      evalAfterForMover: 0,
      cpLoss: 0,
      classification: "blunder",
      bestUci: line.pv[0],
      bestSan: first.san,
      pv: line.pv,
      tacticalMotifs: [],
      repertoire: { id: line.id, color: line.color, opening: line.opening, setupUci: line.setupUci, level: line.level, note: line.note, fix: line.fix },
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ tracking and choice */

export function emptyRepertoireState(): RepertoireState {
  return { version: 1, entries: {}, log: [] };
}

export function recordRepertoireResult(state: RepertoireState, info: Pick<RepertoireInfo, "id">, outcome: AttemptOutcome, now: number = Date.now()): RepertoireState {
  const entries = { ...state.entries, [info.id]: scheduleNext(state.entries[info.id] ?? null, outcome, now) };
  const entry: RepertoireLogEntry = { id: info.id, ok: outcome.ok && !outcome.solutionShown, at: new Date(now).toISOString() };
  return { version: 1, entries, log: [entry, ...state.log].slice(0, MAX_LOG) };
}

export type RepertoireStatus = "new" | "due" | "solid";

/** “solid”: succeeded twice in a row and not yet due for review. */
export function repertoireStatus(state: RepertoireState, id: string, now: number): RepertoireStatus {
  const entry = state.entries[id];
  if (!entry) return "new";
  return isDue(entry, now) || entry.streak < 2 ? "due" : "solid";
}

export type RepertoireSummary = { total: number; due: number; solid: number };

export function summarizeRepertoire(lines: RepertoireLine[], state: RepertoireState, now: number): RepertoireSummary {
  const statuses = lines.map((line) => repertoireStatus(state, line.id, now));
  return { total: lines.length, due: statuses.filter((status) => status === "due").length, solid: statuses.filter((status) => status === "solid").length };
}

/** Groups by opening, the most worked on first; positions with no recognised opening are apart. */
export function groupByOpening(lines: RepertoireLine[]): { opening: string | null; lines: RepertoireLine[] }[] {
  const groups = new Map<string | null, RepertoireLine[]>();
  for (const line of lines) groups.set(line.opening, [...(groups.get(line.opening) ?? []), line]);
  return [...groups.entries()]
    .map(([opening, list]) => ({ opening, lines: list }))
    .sort((a, b) => (a.opening === null ? 1 : b.opening === null ? -1 : b.lines.length - a.lines.length || a.opening.localeCompare(b.opening)));
}

/**
 * Session: the positions missed last time, at random places; around them, the positions to review first (the most overdue), then the new ones in the game's order (the first moves first),
 * then the oldest. A position already replayed in another's line is not offered twice, unless it was missed.
 */
export function pickRepertoire(
  all: RepertoireLine[],
  state: RepertoireState,
  options: { color?: RepertoireColor | null; opening?: string | null | undefined; count?: number; now?: number; random?: () => number } = {},
): RepertoireLine[] {
  const { color = null, count = REPERTOIRE_SESSION_SIZE, now = Date.now(), random = Math.random } = options;
  const chosen = all.filter((line) => (!color || line.color === color) && (options.opening === undefined || line.opening === options.opening));
  const failed = latestMisses(chosen, (line) => state.entries[line.id], Math.floor(count * REVIEW_SHARE));
  const pool = chosen.filter((line) => !failed.includes(line));
  const due = pool
    .filter((line) => state.entries[line.id] && isDue(state.entries[line.id], now))
    .sort((a, b) => Date.parse(state.entries[a.id].dueAt) - Date.parse(state.entries[b.id].dueAt));
  const fresh = pool.filter((line) => !state.entries[line.id]).sort((a, b) => a.moveNumber - b.moveNumber || b.games - a.games);
  const rest = pool
    .filter((line) => state.entries[line.id] && !isDue(state.entries[line.id], now))
    .sort((a, b) => Date.parse(state.entries[a.id].lastAt) - Date.parse(state.entries[b.id].lastAt));
  const others = [...due, ...fresh, ...rest];
  const places = count - failed.length;
  const picked: RepertoireLine[] = [];
  const covered = new Set<string>();
  for (const line of [...scatter(failed, others.slice(0, places), random), ...others.slice(places)]) {
    if (picked.length >= count) break;
    if (covered.has(line.id) && !failed.includes(line)) continue;
    picked.push(line);
    // The positions that the line replays next (the opposing move then yours) count as seen.
    let fen = line.fen;
    try {
      const chess = new Chess(fen);
      line.pv.forEach((uci, index) => {
        chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        fen = chess.fen();
        if (index % 2 === 1) covered.add(`${line.color}:${fenPositionKey(fen)}`);
      });
    } catch {
      // Unreadable line: only its first position is set aside.
    }
  }
  return picked;
}

/* ------------------------------------------------------------------ stockage */

export function parseRepertoireState(value: unknown): RepertoireState {
  if (!value || typeof value !== "object") return emptyRepertoireState();
  const data = value as Partial<RepertoireState>;
  if (data.version !== 1) return emptyRepertoireState();
  const entries = data.entries && typeof data.entries === "object" && !Array.isArray(data.entries) ? data.entries : {};
  const log = Array.isArray(data.log) ? data.log.filter((entry): entry is RepertoireLogEntry => !!entry && typeof entry.id === "string" && typeof entry.ok === "boolean") : [];
  return { version: 1, entries: entries as Record<string, AdaptiveEntry>, log: log.slice(0, MAX_LOG) };
}

export function loadRepertoireState(): RepertoireState {
  try {
    return parseRepertoireState(readStoredJson(REPERTOIRE_STORAGE_KEY, null));
  } catch {
    return emptyRepertoireState();
  }
}

/** Records a result (reread, pure update, write) and returns the new state. */
export function recordRepertoireAttempt(info: Pick<RepertoireInfo, "id">, outcome: AttemptOutcome, now: number = Date.now()): RepertoireState {
  const next = recordRepertoireResult(loadRepertoireState(), info, outcome, now);
  try {
    localStorage.setItem(REPERTOIRE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // This session's tracking stays displayed if the storage is unavailable.
  }
  return next;
}
