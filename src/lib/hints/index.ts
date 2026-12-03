/** Public API of Galahad's hints: the code is split by subject in this folder. */
export { parseUci, isQuietExplanation, replayLine } from "./core";
export type { MaterialComparison, ReplyContext } from "./core";
export { threatHint, ANSWER_KEYS, opponentQuestion, opponentTurnFen, ignoredThreatLine, exerciseQuestion, weaknessQuestion } from "./question";
export type { OpponentChoice, ThreatKind, OpponentReveal, OpponentQuestion, WeaknessQuestion } from "./question";
export { refutationQuestion } from "./refutation";
export type { RefutationQuestion } from "./refutation";
export { bestMoveTheme, missedThemeText, motifHint, pieceHint, variationHint } from "./theme";
export { playedThreatArrows, replyThreatMarks, captureBalance } from "./marks";
export type { ThreatMark } from "./marks";
export { lineWalkthrough, skippedCapture, opponentMoveCost, capturePunishment, passedPawns, exposedKing, openFileAgainstKing } from "./line";
export type { LineStep, LineCue, Punishment } from "./line";
export { concession, solutionExplanation, solutionThemes } from "./solution";
export { scoreSentence, bandsLost,lineReplyExplanation, evenTrade, replyPlan, positionalDamage, positionalDefect, replyExplanation } from "./reply";
export type { ScoreComparison, DefectKind, PositionalDefect } from "./reply";
export { explainRejectedMove } from "./rejected";
export type { ExplainRejectedMoveInput } from "./rejected";
export { materialComparison, lineWinsMaterial, lineLosesMaterial, capturedValue } from "./material";
