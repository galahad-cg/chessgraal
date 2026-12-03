import { expectedScore } from "./accuracy";
import { getActiveLanguage, tr } from "../i18n";
import type { MessageKey } from "../i18n/fr";
import type { DisplayClass, MoveClass, TacticalMotif } from "./types";

const CLASSIFICATION_LABELS: Record<DisplayClass, MessageKey> = {
  brilliant: "cls.brilliant",
  great: "cls.great",
  best: "cls.best",
  excellent: "cls.excellent",
  good: "cls.good",
  book: "cls.book",
  inaccuracy: "cls.inaccuracy",
  miss: "cls.miss",
  mistake: "cls.mistake",
  blunder: "cls.blunder",
};

const FRENCH_PIECES: Record<string, string> = { K: "R", Q: "D", R: "T", B: "F", N: "C" };

/** Writes the moves of a text in French (Nxd5 → Cxd5, e8=Q → e8=D). To be applied only on display: the rest of the code reads chess.js's SAN. In English, chess.js's SAN is already right: the text is returned as it is. */
export function frenchSan(text: string): string {
  if (getActiveLanguage() !== "fr") return text;
  return text.replace(/\b([KQRBN])(?=[a-h]?[1-8]?x?[a-h][1-8])|(?<==)[QRBN]\b/g, (piece) => FRENCH_PIECES[piece]);
}

export function classificationLabel(classification: string): string {
  const key = CLASSIFICATION_LABELS[classification as DisplayClass];
  return key ? tr(key) : classification;
}

/**
 * Class to display (badge, table): « Missed » replaces the inaccuracy or mistake that lets an opportunity pass,
 * « Theory » a known opening move. A move that loses points is still flagged, even in theory.
 */
export function displayClassification(move: { classification: MoveClass; missed?: boolean }, inTheory = false): DisplayClass {
  if (move.missed) return "miss";
  const faulty = move.classification === "inaccuracy" || move.classification === "mistake" || move.classification === "blunder";
  return inTheory && !faulty ? "book" : move.classification;
}

export function getPlayerName(headers: Record<string, string>, color: "White" | "Black"): string {
  const name = headers[color]?.trim();
  if (!name || name === "?") return tr(color === "White" ? "player.whites" : "player.blacks");
  return name;
}

/** Stockfish score (point of view of the side to move in `fen`) brought back to White's point of view. */
export function whitePovScore(score: number, fen: string): number {
  return fen.split(" ")[1] === "b" ? -score : score;
}

/** Share (in %) of the evaluation bar occupied by White's advantage; a mate fills the bar entirely. */
export function evaluationBarShare(score: number | undefined): number {
  if (score === undefined || !Number.isFinite(score)) return 50;
  if (score >= 90000) return 100;
  if (score <= -90000) return 0;
  return Math.max(3, Math.min(97, expectedScore(score, null) * 100));
}

export function formatEvaluation(score: number | undefined): string {
  if (score === undefined || !Number.isFinite(score)) return "—";

  // Mates are converted to ±(100000 − 100 × distance), hence always >= 90000 in absolute value:
  // do not present them as centipawns (« +999.00 »).
  if (Math.abs(score) >= 90000) return `${score > 0 ? "+" : "-"}${tr("fmt.mate")}`;

  return `${score > 0 ? "+" : ""}${(score / 100).toFixed(2)}`;
}

/** Evaluation for the bar (30 px wide): « +Mate » was cut off there, so the mate is written « +#3 » (distance deduced from the score; « # » alone if unknown). */
export function formatEvaluationShort(score: number | undefined): string {
  if (score === undefined || !Number.isFinite(score) || Math.abs(score) < 90000) return formatEvaluation(score);
  const distance = Math.round((100000 - Math.abs(score)) / 100);
  return `${score > 0 ? "+" : "-"}#${distance > 0 ? distance : ""}`;
}

/** Tactical motifs of a move; tolerates analyses saved before their addition. */
export function getTacticalMotifs(move: { tacticalMotifs?: TacticalMotif[] }): TacticalMotif[] {
  return Array.isArray(move.tacticalMotifs) ? move.tacticalMotifs : [];
}
