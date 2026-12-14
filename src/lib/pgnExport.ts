import { classificationLabel } from "./reviewFormat";
import type { MoveClass, ReviewMove, ReviewResult } from "./types";
import { L } from "./hints/core";

/** Standard NAG annotations (PGN) for the classes that have one. */
const NAGS: Partial<Record<MoveClass, string>> = {
  brilliant: "$3",
  great: "$1",
  inaccuracy: "$6",
  mistake: "$2",
  blunder: "$4",
};

const SHOWN_CLASSES: MoveClass[] = ["brilliant", "great", "inaccuracy", "mistake", "blunder"];

/** Evaluation after the move in [%eval] format (White's point of view), or null if unknown. */
function evalTag(move: ReviewMove, whitePov: number | undefined): string | null {
  if (move.evalAfterMate != null) {
    // The mate is announced from the point of view of the side to move, that is the opponent of the one who has just played.
    const forWhite = move.color === "w" ? -move.evalAfterMate : move.evalAfterMate;
    return `[%eval #${forWhite}]`;
  }
  if (whitePov === undefined || !Number.isFinite(whitePov)) return null;
  return `[%eval ${(whitePov / 100).toFixed(2)}]`;
}

/** A closing brace would end the PGN comment; line breaks are allowed there but hamper reading. */
const commentText = (text: string) => text.replace(/[{}]/g, "").replace(/\s*\n\s*/g, " ").trim();

function comment(move: ReviewMove, whitePov: number | undefined, note: string | undefined): string {
  const parts: string[] = [];
  const tag = evalTag(move, whitePov);
  if (tag) parts.push(tag);
  if (SHOWN_CLASSES.includes(move.classification)) {
    let text = classificationLabel(move.classification);
    if (move.bestSan && move.bestSan !== move.san && move.classification !== "brilliant" && move.classification !== "great") {
      text += L(`, meilleur coup : ${move.bestSan}`, `, best move: ${move.bestSan}`);
    }
    parts.push(text);
  }
  if (note) parts.push(note);
  return commentText(parts.join(" "));
}

/**
 * Full PGN of the analysed game, with [%eval] evaluations, move classes (NAG) and best moves as comments, plus the
 * player's personal notes (`notes` per half-move; note 0, on the game, precedes the first move).
 */
export function annotatedPgn(review: ReviewResult, notes: Record<string, string> = {}): string {
  const headers = Object.entries(review.game.headers)
    .map(([key, value]) => `[${key} "${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`)
    .join("\n");
  const tokens: string[] = [];
  const gameNote = notes[0] ? commentText(notes[0]) : "";
  if (gameNote) tokens.push(`{ ${gameNote} }`);
  review.moves.forEach((move, index) => {
    const nag = NAGS[move.classification];
    const text = comment(move, review.evaluationsWhitePov[move.ply], notes[move.ply]);
    // Black's move number is repeated after a comment (“1... e5”), and at the first move if Black starts.
    const number = move.color === "w" ? `${move.moveNumber}.` : index === 0 || tokens[tokens.length - 1]?.endsWith("}") ? `${move.moveNumber}...` : "";
    tokens.push([number, move.san, nag, text ? `{ ${text} }` : ""].filter(Boolean).join(" "));
  });
  const result = review.game.headers.Result || "*";
  return `${headers}\n\n${tokens.join(" ")} ${result}\n`;
}
