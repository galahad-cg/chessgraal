import type { LineStep } from "../../lib/hints";
import { L } from "../../lib/hints/core";

/** Depth of the exercise's Stockfish evaluations. */
export const EXERCISE_DEPTH = 12;
/** Minimum delay before Stockfish's reply in “Continuer la partie” mode. */
export const ENGINE_REPLY_MIN_MS = 900;
/** Said when returning to a position where the opponent is to move: the player may try another move there in their place. */
export const opponentSeat = () => L("Ici, c’est à lui de jouer : déplace sa pièce pour essayer un autre coup.", "It is his turn to move here: move his piece to try another move.");
/** Fades in half a second, before the voice has time to start: this message is not read. */
export const opponentTurn = () => L("L’adversaire joue son coup…", "Your opponent is playing…");
/** Galahad announces only the side to move, never “À toi de jouer”: “Trait aux Blancs”. */
export const sideToMove = (color: "w" | "b") => (color === "w" ? L("Trait aux Blancs", "White to move") : L("Trait aux Noirs", "Black to move"));
/** The same, as a sentence of the bubble. */
export const sideToMoveLine = (color: "w" | "b") => `${sideToMove(color)}.`;

/** Arrow of the pin Galahad points at in a line. */
export const PIN_COLOR = "#f59e0b";

/** Text of a line move with what the avoided capture would cost; the tally stays last. */
export function withPunishment({ text, tally }: LineStep, punishment?: string): string {
  if (!punishment) return text;
  const lines = text.split("\n");
  lines.splice(lines.length - tally.length, 0, punishment);
  return lines.join("\n");
}
