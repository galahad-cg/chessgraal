import type { CSSProperties } from "react";
import { Chess } from "chess.js";

/**
 * Highlight of the last move played: an outline on the starting square and one on the arrival square,
 * in a colour specific to the side that has just played (cyan for White, orange for Black).
 * One colour per side (--lm-* variables of the theme), identical on light and dark squares.
 * The contrast (WCAG 1.4.11 / RGAA, 3:1) comes from a double white then dark edging along the square's edge:
 * one or the other always stands out from the background, whatever the square's shade.
 */
export const LAST_MOVE_COLORS = { w: "var(--lm-w, #19e6ff)", b: "var(--lm-b, #f97316)" } as const;
/** Best-move arrows: --arrow-w/b if the theme defines them (e.g. Brocéliande, where the last move's yellow is hard to see as an arrow), otherwise the last move's colour. */
export const ARROW_COLORS = { w: `var(--arrow-w, ${LAST_MOVE_COLORS.w})`, b: `var(--arrow-b, ${LAST_MOVE_COLORS.b})` } as const;
const EDGE_LIGHT = "#ffffff";
const EDGE_DARK = "#0d1117";
const EDGE_WIDTH_PX = 1;
const OUTLINE_WIDTH_PX = 4;

const VERDICT_CLASSES = new Set(["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "miss", "mistake", "blunder"]);

export type LastMove = { from: string; to: string; color: "w" | "b" };

const UCI_PATTERN = /^([a-h][1-8])([a-h][1-8])[qrbn]?$/;

/** Piece placed on a square from the “placement” part of a FEN (or null). */
function pieceOnSquare(fen: string, square: string): string | null {
  const rows = (fen.split(" ")[0] ?? "").split("/");
  if (rows.length !== 8) return null;
  const row = rows[8 - Number(square[1])];
  const targetFile = square.charCodeAt(0) - 97;
  let file = 0;
  for (const char of row) {
    if (/[1-8]/.test(char)) file += Number(char);
    else {
      if (file === targetFile) return char;
      file += 1;
    }
  }
  return null;
}

/**
 * Last move (squares + side) from its UCI notation and the position displayed AFTER that move.
 * The side is that of the piece that arrived on the arrival square; without a piece there (move inconsistent
 * with the position), nothing is shown rather than inventing a highlight.
 */
export function lastMoveFromFen(fenAfter: string, uci: string | null | undefined): LastMove | null {
  const match = uci ? UCI_PATTERN.exec(uci) : null;
  if (!match) return null;
  const piece = pieceOnSquare(fenAfter, match[2]);
  if (!piece) return null;
  return { from: match[1], to: match[2], color: piece === piece.toUpperCase() ? "w" : "b" };
}

/** Square styles for <Chessboard options={{ squareStyles }}>: inner outline, without touching the squares' background. */
export function lastMoveSquareStyles(lastMove: LastMove | null, verdict?: string | null): Record<string, CSSProperties> {
  if (!lastMove) return {};
  // Inner shadows: the first listed is drawn on top, so from the edge towards the centre = white, dark, colour.
  const outerEdge = EDGE_WIDTH_PX;
  const innerEdge = EDGE_WIDTH_PX * 2;
  // `verdict`: classification of the move (best, mistake…), to reuse the colour of its badge when the theme asks for it.
  const color = verdict && VERDICT_CLASSES.has(verdict) ? `var(--cls-${verdict})` : LAST_MOVE_COLORS[lastMove.color];
  // Setting “Highlight last move” off: the root sets --lm-alpha to 0 % and every layer below becomes transparent.
  const fade = (c: string) => `color-mix(in srgb, ${c} var(--lm-alpha, 100%), transparent)`;
  const style: CSSProperties = {
    boxShadow: [
      `inset 0 0 0 ${outerEdge}px ${fade(`var(--lm-edge-light, ${EDGE_LIGHT})`)}`,
      `inset 0 0 0 ${innerEdge}px ${fade(`var(--lm-edge-dark, ${EDGE_DARK})`)}`,
      `inset 0 0 0 calc(${innerEdge}px + var(--lm-thick, ${OUTLINE_WIDTH_PX}px)) ${fade(color)}`,
    ].join(", "),
    // “Tournament” theme: square tinted rather than framed (--lm-fill = share of colour; 0 % = no veil). Layer added over the square's colour.
    backgroundImage: `linear-gradient(${fade(`color-mix(in srgb, ${color} var(--lm-fill, 0%), transparent)`)}, ${fade(`color-mix(in srgb, ${color} var(--lm-fill, 0%), transparent)`)})`,
  };
  return { [lastMove.from]: style, [lastMove.to]: { ...style } };
}

/** King of the side to move in check: red halo that pulses once then stays fixed as long as the check lasts (`check-glow` animation of styles/, cut by prefers-reduced-motion). Unreadable position: nothing. */
export function checkSquareStyles(fen: string): Record<string, CSSProperties> {
  // Called in render by every board (some re-render 4 times a second): remember the last positions rather than rebuild a Chess each time.
  const known = checkStyles.get(fen);
  if (known) return known;
  const styles = computeCheckStyles(fen);
  if (checkStyles.size >= MAX_CHECK_STYLES) checkStyles.delete(checkStyles.keys().next().value!);
  checkStyles.set(fen, styles);
  return styles;
}

const checkStyles = new Map<string, Record<string, CSSProperties>>();
const MAX_CHECK_STYLES = 16;

function computeCheckStyles(fen: string): Record<string, CSSProperties> {
  try {
    const chess = new Chess(fen);
    if (!chess.inCheck()) return {};
    const king = chess.findPiece({ type: "k", color: chess.turn() })[0];
    if (!king) return {};
    return { [king]: {
      backgroundImage: "radial-gradient(circle, rgb(239 68 68 / .55) 0%, rgb(239 68 68 / .18) 55%, transparent 75%)",
      animation: "check-glow 1.2s ease-in-out 1 forwards",
    } };
  } catch {
    return {};
  }
}

/** Merges two sets of square styles: `overlay` completes or replaces property by property. */
export function mergeSquareStyles(
  base: Record<string, CSSProperties>,
  overlay: Record<string, CSSProperties>,
): Record<string, CSSProperties> {
  const merged: Record<string, CSSProperties> = { ...base };
  for (const [square, style] of Object.entries(overlay)) merged[square] = { ...merged[square], ...style };
  return merged;
}

/** Squares marked by the coach: pinned piece (yellow), pinning piece (dotted), threatened piece (orange). */
export function threatSquareStyles(marks: readonly { square: string; kind?: string }[]): Record<string, CSSProperties> {
  const styles: Record<string, CSSProperties> = {};
  for (const { square, kind } of marks) {
    styles[square] = kind === "pin"
      ? { background: "rgba(246, 220, 86, .48)" }
      : kind === "anchor"
        ? { outline: "2px dashed rgba(246, 220, 86, .9)", outlineOffset: "-3px", background: "rgba(246, 220, 86, .14)" }
        : { boxShadow: "inset 0 0 0 3px rgba(255, 150, 40, .9)", background: "rgba(255, 150, 40, .16)" };
  }
  return styles;
}

/**
 * Squares of the move to play (hints of the openings, traps and favourites workshops): the last move’s outline, same layers and thickness,
 * in amber, so that both kinds of frame on a board look alike. Not faded by the “Highlight last move” setting.
 */
export function moveHintSquareStyles(square: string): Record<string, CSSProperties> {
  const color = "#f59e0b";
  return {
    [square]: {
      boxShadow: [
        `inset 0 0 0 ${EDGE_WIDTH_PX}px ${EDGE_LIGHT}`,
        `inset 0 0 0 ${EDGE_WIDTH_PX * 2}px ${EDGE_DARK}`,
        `inset 0 0 0 calc(${EDGE_WIDTH_PX * 2}px + var(--lm-thick, ${OUTLINE_WIDTH_PX}px)) ${color}`,
      ].join(", "),
      backgroundColor: "rgba(245,158,11,.4)",
    },
  };
}

/** Hint 3: the square of the piece to play, circled in blue. */
export function hintSquareStyles(square: string): Record<string, CSSProperties> {
  return { [square]: { boxShadow: "inset 0 0 0 3px rgba(70, 150, 255, .95)", background: "rgba(70, 150, 255, .18)" } };
}

/**
 * Interaction styles: marked squares (right click, each with its colour), then selected square, then dots of the legal moves,
 * each overriding the previous one on the same square.
 */
export function interactionSquareStyles(
  annotatedSquares: Iterable<readonly [square: string, colour: string]>,
  selectedSquare: string | null,
  legalTargets: readonly string[],
  /** Legal targets that hold a piece (captures): a dot would sit behind it, they get a ring around the piece instead. */
  captureTargets: readonly string[] = [],
): Record<string, CSSProperties> {
  const styles: Record<string, CSSProperties> = {};
  for (const [square, colour] of annotatedSquares) styles[square] = { background: colour };
  if (selectedSquare) styles[selectedSquare] = { background: "rgba(246, 220, 86, .48)" };
  for (const square of legalTargets) {
    styles[square] = captureTargets.includes(square)
      ? { background: "radial-gradient(circle, transparent 0%, transparent 78%, rgba(24,32,38,.5) 80%)" }
      : { background: "radial-gradient(circle, rgba(24,32,38,.38) 23%, transparent 26%)" };
  }
  return styles;
}
