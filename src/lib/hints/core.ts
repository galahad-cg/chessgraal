/** Constants, piece names and small utilities shared by the other hint files. */
import { Chess, type Move, type Square } from "chess.js";
import { applyUci } from "../exerciseSequence";
import { getActiveLanguage } from "../../i18n";

/**
 * Progressive hints of an exercise: threat, motif, then line (specification §5), and explanation of the
 * best opponent reply after a missed move. Everything is computed with chess.js from the position and the
 * analysis's reference move: no strategic explanation is invented.
 */

/**
 * Language of Galahad's texts. The sentences are built by the code (agreements, pieces, squares): `L(French, English)`
 * picks the active language's version, the French version staying as it is. The regexes that reread these texts
 * (weight of a finding, theme, reply plan) must therefore accept both languages.
 */
export const inFrench = () => getActiveLanguage() === "fr";

export const L = (fr: string, en: string): string => (inFrench() ? fr : en);

type PieceKey = "p" | "n" | "b" | "r" | "q" | "k";

/** Per-piece table whose value follows the active language at each read. */
const perLanguage = (fr: Record<PieceKey, string>, en: Record<PieceKey, string>): Readonly<Record<PieceKey, string>> => {
  const table = {} as Record<PieceKey, string>;
  for (const key of Object.keys(fr) as PieceKey[]) Object.defineProperty(table, key, { get: () => (inFrench() ? fr[key] : en[key]), enumerable: true });
  return table;
};

export const PIECE_NAMES = perLanguage({ p: "pion", n: "cavalier", b: "fou", r: "tour", q: "dame", k: "roi" }, { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" });

export const PIECE_ARTICLES = perLanguage({ p: "un", n: "un", b: "un", r: "une", q: "une", k: "un" }, { p: "a", n: "a", b: "a", r: "a", q: "a", k: "a" });

export const PIECE_POSSESSIVES = perLanguage({ p: "ton", n: "ton", b: "ton", r: "ta", q: "ta", k: "ton" }, { p: "your", n: "your", b: "your", r: "your", q: "your", k: "your" });

/** The piece names of both languages, for the regexes that reread an already built text. */
export const PIECE_WORDS = "pion|cavalier|fou|tour|dame|roi|pawn|knight|bishop|rook|queen|king";

export const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 } as const;

/** Maximum length (in half-moves) of the engine line examined to quantify a material loss. */
export const MAX_LINE_PLIES = 12;

export const NO_THREAT_FALLBACK = "aucune menace immédiate";

/** Fallback sentence of the active language when the opponent's reply threatens nothing specific. */
export const noThreatFallback = () => L(NO_THREAT_FALLBACK, "no immediate threat");

/** Beyond this gap, a reply where nothing is seen probably hides a threat that one cannot name. */
export const HARMLESS_GAP_CP = 150;

/** Material count horizon: far enough to see a piece recaptured after an intermediate move. */
export const MATERIAL_PLIES = 6;

/** Material balance of a refused move: `played` in points for the player, `text` the sentence to display. */
export type MaterialComparison = { text: string; played: number };

/** What the panel knows about the move played: its arrival square, the balance already displayed (the only one to give), and the line from the reply if `pv` is not passed. */
export type ReplyContext = { playedTo?: string; material?: MaterialComparison | null; lineAhead?: string[]; before?: { fen: string; uci: string; bestUci?: string } };

export const SQUARES = Array.from("abcdefgh").flatMap((file) => Array.from("12345678").map((rank) => `${file}${rank}` as Square));

type UciParts = { from: Square; to: Square; promotion?: string };

export function parseUci(uci: string): UciParts | null {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
  return match ? { from: match[1] as Square, to: match[2] as Square, promotion: match[3] } : null;
}

/** Random wording among several: the hints do not always repeat the same sentence. */
/** Like `pick` without a position: free draw among the phrasings of the intention that have not been said recently. */
export const pickAs = (intent: string, ...variants: string[]) => pick(intent, variants);

export const say = (...variants: string[]) => variants[Math.floor(Math.random() * variants.length)];

/** Variant fixed by the position: the same move keeps its text from one reread to the next, but Galahad repeats himself less from one position to the next. */
export const vary = (seed: string, variants: string[]) => variants[[...seed].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7) % variants.length];

const PICK_CACHE_LIMIT = 400;
/** How many recent phrasings (of the same intention) we avoid repeating. */
const PICK_MEMORY = 3;
const recentPicks = new Map<string, number[]>();
const settledPicks = new Map<string, number>();

/** Forgets what has already been said (for the tests). */
export const resetPicks = () => { recentPicks.clear(); settledPicks.clear(); };

/**
 * Phrasing of an intention (« well spotted », « worse position »…) that avoids those said in the last bubbles.
 * With `seed` (the position), the same move keeps its sentence from one reread to the next; without it, the draw is free among the phrasings not yet repeated.
 * The variants of an intention must keep the same order, the memory retains their rank.
 */
export function pick(intent: string, variants: string[], seed?: string): string {
  if (variants.length < 2) return variants[0];
  const key = `${inFrench() ? "fr" : "en"}|${intent}|${seed}`;
  const kept = seed === undefined ? undefined : settledPicks.get(key);
  if (kept !== undefined && kept < variants.length) return variants[kept];
  const memoryKey = `${inFrench() ? "fr" : "en"}|${intent}`;
  const recent = recentPicks.get(memoryKey) ?? [];
  const ranks = variants.map((_, rank) => rank);
  const unseen = ranks.filter((rank) => !recent.includes(rank));
  const pool = unseen.length ? unseen : ranks.filter((rank) => rank !== recent[recent.length - 1]);
  const rank = seed === undefined ? pool[Math.floor(Math.random() * pool.length)] : pool[[...seed].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7) % pool.length];
  recentPicks.set(memoryKey, [...recent, rank].slice(-Math.min(PICK_MEMORY, variants.length - 1)));
  if (seed !== undefined) {
    if (settledPicks.size >= PICK_CACHE_LIMIT) settledPicks.clear();
    settledPicks.set(key, rank);
  }
  return variants[rank];
}

export const QUIET_LINES = ["rien de spectaculaire, mais c’est le coup le plus solide ici", "pas de coup d’éclat, juste le plus solide", "ça ne paie pas de mine, mais rien n’est plus solide", "rien de brillant, mais rien de mieux"];

const QUIET_LINES_EN = ["nothing spectacular, but it is the soundest move here", "no flashy move, just the soundest one", "it does not look like much, but nothing is sounder", "nothing brilliant, but nothing better"];

export const quietLines = () => (inFrench() ? QUIET_LINES : QUIET_LINES_EN);

export const THREAT_VERBS = ["il menace", "il vise", "il s’en prend à"];

export const threatVerbs = () => (inFrench() ? THREAT_VERBS : ["it threatens", "it targets", "it goes after"]);

/** True if the explanation notes an unremarkable move: Galahad cannot be enthusiastic about it in the same bubble. */
export const isQuietExplanation = (text: string) => [...QUIET_LINES, ...QUIET_LINES_EN].some((line) => text.toLowerCase().includes(line));

/**
 * Material gain of the side that first captures a piece of value `target` on a square, each side recapturing with its
 * least valuable piece (sorted values) and able to stop. Limit: pins and x-ray attacks ignored.
 */
export function exchangeGain(target: number, mine: number[], theirs: number[]): number {
  if (!mine.length) return 0;
  return Math.max(0, target - exchangeGain(mine[0], theirs, mine.slice(1)));
}

/** Increasing values of the pieces placed on `squares`. */
export const squareValues = (chess: Chess, squares: Square[]) => squares.map((from) => PIECE_VALUES[chess.get(from)?.type ?? "k"]).sort((x, y) => x - y);

/** Moment of the gain. On a single full move, the balance already counts the reply: Qxf3 takes a bishop, but dxe5 recaptures a pawn. */
export const afterMoves = (count: number, seed: string, afterReply: string) =>
  count > 1 ? pick("after-moves", inFrench() ? [`au bout de ${count} coups`, `${count} coups plus tard`, `en ${count} coups`] : [`after ${count} moves`, `${count} moves later`, `in ${count} moves`], seed) : afterReply;

export const materialPoints = (points: number) => L(`${points} point${points > 1 ? "s" : ""} de matériel`, `${points} point${points > 1 ? "s" : ""} of material`);

export function playUci(chess: Chess, uci: string): Move | null {
  const parts = parseUci(uci);
  try {
    return parts ? chess.move(parts) : null;
  } catch {
    return null;
  }
}

/** Position `fen` with `color` to move. */
export function withTurn(fen: string, color: "w" | "b"): Chess {
  const fields = fen.split(" ");
  fields[1] = color;
  fields[3] = "-";
  return new Chess(fields.join(" "));
}

/** Plays the UCI line from the position; null if a move is invalid. */
export function replayLine(fen: string, line: string[]): Move[] | null {
  try {
    const chess = new Chess(fen);
    const moves: Move[] = [];
    for (const uci of line) {
      const played = applyUci(chess, uci);
      if (!played) return null;
      moves.push(played);
    }
    return moves;
  } catch {
    return null;
  }
}

const ROOK_DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const BISHOP_DIRECTIONS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export const SLIDER_DIRECTIONS = { r: ROOK_DIRECTIONS, b: BISHOP_DIRECTIONS, q: [...ROOK_DIRECTIONS, ...BISHOP_DIRECTIONS] } as const;

/** « e » of the participles agreed with a feminine piece (queen, rook): cloué·e, attaqué·e. Reserved for French sentences. */
export const feminine = (type: keyof typeof PIECE_NAMES) => (type === "r" || type === "q" ? "e" : "");

export const pieceName = (type: keyof typeof PIECE_NAMES) => `${PIECE_POSSESSIVES[type]} ${PIECE_NAMES[type]}`;

/** « le/la » (the) before a piece. */
export const definite = (type: keyof typeof PIECE_NAMES) => L(feminine(type) ? "la" : "le", "the");

/** « son/sa » (his): possessive of the opponent's piece. */
export const theirs = (type: keyof typeof PIECE_NAMES) => L(feminine(type) ? "sa" : "son", "their");


export const describePiece = (type: keyof typeof PIECE_NAMES, square: Square) => `${pieceName(type)} ${square}`;

/** Squares the piece on `square` can legally capture (pins respected); null if the position does not lend itself to it. */
export function legalCaptureTargets(chess: Chess, square: Square, color: "w" | "b"): Set<Square> | null {
  try {
    return new Set(withTurn(chess.fen(), color).moves({ square, verbose: true }).filter((m) => m.captured).map((m) => m.to));
  } catch {
    return null;
  }
}

/**
 * A piece is defended if the side `color` can legally recapture it (pinned defender, king facing a protected
 * square or unparried check = no recapture; `ignoring` removes a piece from the board). The piece is replaced by an opposing piece so that the recapture is a capture.
 */
export function isDefended(chess: Chess, square: Square, color: "w" | "b", ignoring?: Square): boolean {
  const piece = chess.get(square);
  if (!piece) return false;
  try {
    const simulated = withTurn(chess.fen(), color);
    if (ignoring) simulated.remove(ignoring);
    simulated.remove(square);
    simulated.put({ type: piece.type, color: color === "w" ? "b" : "w" }, square);
    // In check, only the moves that parry are legal: the guard will recapture once the check is parried.
    const guards = simulated.attackers(square, color);
    if (simulated.isCheck()) return guards.length > 0;
    // A legal recapture comes from a piece that attacks the square: only those are examined (and only their own moves), not the whole position.
    return guards.some((from) => simulated.moves({ square: from, verbose: true }).some((m) => m.to === square && m.captured));
  } catch {
    return chess.attackers(square, color).length > 0;
  }
}

/** Value of the least valuable piece of `color` that can legally capture on `square`; null if none. */
export function cheapestRecapture(chess: Chess, square: Square, color: "w" | "b"): number | null {
  try {
    const side = withTurn(chess.fen(), color);
    // Only the pieces that attack the square can capture there: their moves are generated one by one, not those of the whole position.
    const values = side.attackers(square, color).flatMap((from) => side.moves({ square: from, verbose: true }).filter((m) => m.to === square && m.captured).map((m) => PIECE_VALUES[m.piece]));
    return values.length ? Math.min(...values) : null;
  } catch {
    return null;
  }
}

/** Walks a ray from `from` and returns the first two pieces met. */
export function piecesAlongRay(chess: Chess, from: Square, [df, dr]: readonly number[]): { square: Square; type: keyof typeof PIECE_NAMES; color: "w" | "b" }[] {
  const found: { square: Square; type: keyof typeof PIECE_NAMES; color: "w" | "b" }[] = [];
  let file = from.charCodeAt(0) - 97 + df;
  let rank = Number(from[1]) - 1 + dr;
  while (file >= 0 && file < 8 && rank >= 0 && rank < 8 && found.length < 2) {
    const square = `${String.fromCharCode(97 + file)}${rank + 1}` as Square;
    const piece = chess.get(square);
    if (piece) found.push({ square, type: piece.type, color: piece.color });
    file += df;
    rank += dr;
  }
  return found;
}

/** A finding verified on the position: its text, its nature and its weight in points (Infinity = always first). */
export const KING_WEIGHT = 6;

export type Finding = { kind: "capture" | "saved" | "declined" | "tactic" | "hanging" | "weak" | "line" | "foiled"; text: string; weight: number };

export const finding = (kind: Finding["kind"], text: string, weight: number): Finding => ({ kind, text, weight });

export function materialOf(chess: Chess, color: "w" | "b"): number {
  return chess
    .board()
    .flat()
    .reduce((sum, piece) => (piece && piece.color === color && piece.type !== "k" ? sum + PIECE_VALUES[piece.type] : sum), 0);
}
