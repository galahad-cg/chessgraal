import type { PieceRenderObject } from "react-chessboard";
import { defaultPieces } from "react-chessboard";
import { L } from "./hints/core";

export type BoardPieceTheme = "table-ronde" | "excalibur";

export const BOARD_PIECE_THEME_OPTIONS: Array<{
  value: BoardPieceTheme;
  label: string;
}> = [
  { value: "table-ronde", get label() { return L("Table ronde", "Round Table"); } },
  { value: "excalibur", get label() { return L("Excalibur", "Excalibur"); } },
];

/** Old keys saved in the browser, before the chivalric names. */
const LEGACY_PIECE_THEMES: Record<string, BoardPieceTheme> = { metallic: "excalibur", galahad: "excalibur", classic: "table-ronde" };
export const migratePieceTheme = (value: unknown): unknown => (typeof value === "string" ? LEGACY_PIECE_THEMES[value] ?? value : value);

export function isBoardPieceTheme(value: unknown): value is BoardPieceTheme {
  return BOARD_PIECE_THEME_OPTIONS.some((theme) => theme.value === value);
}

/** “Excalibur” set (metallic): the knight has the head of the coach (32 grid), light steel or anthracite body, highlights and shadows in solid areas. */
const CYBER_BASE = "M6.5 29.5L6.8 26.9C6.9 26 7.9 25.4 9 25.2H23C24.1 25.4 25.1 26 25.2 26.9L25.5 29.5Z";
/** The knight's eye, shared with Galahad's avatar. */
export const KNIGHT_EYE = "M11.72 12.6L13.63 9.9 18.09 10.6 17.14 12.3 13.53 12.8Z";
/** Drawn lines of the knight: base, nostril, brow. */
export const KNIGHT_MARKS = "M9.8 23.1H22.2M8.3 14.7l.7-.6M16.85 10.4L20.66 8.8";
/** Its closed mouth, a fine slit in the muzzle (a horse has no chin). Apart from the marks: Galahad's mouth moves. */
export const KNIGHT_LIPS = "M7.35 16.7Q8.88 16.5 10.11 15.7";
/** Thickness of the closed mouth, finer than the marks: the same on the board, on Galahad and in the icons. */
export const KNIGHT_LIPS_WIDTH = 0.4;
/** Light and shadow of the base, common to the six pieces. */
const BASE_SHADE = "M20.6 25.2H23C24.1 25.4 25.1 26 25.2 26.9L25.5 29.5H19.8C20.6 28.2 20.8 26.6 20.6 25.2Z";
const BASE_SHINE = "M8.8 26.3C8 26.6 7.8 27.4 7.7 28.6H8.6C8.6 27.6 8.8 26.9 9.6 26.3Z";
/** Collar, narrow waist and spread skirt of the queen and the king (the other pieces spread the same way), from the right of the crown to its left. */
const ROYAL_BODY = "H22.6V20H20C20.3 22.4 21.6 24.2 23.6 25.4H8.4C10.4 24.2 11.7 22.4 12 20H9.4V18";
const ROYAL_SHADE = "M19.2 18H22.6V20H18.6ZM12 20H20L20.1 21.1C17.4 21.8 14.6 21.8 11.9 21.1ZM20 20C20.3 22.4 21.6 24.2 23.6 25.4H18.8C17.9 24 17.4 22.1 17.4 20Z";
const ROYAL_SHINE = "M13.5 21.9C13.2 23.1 12.5 24 11.2 24.8H13C14 24 14.4 23 14.4 22Z";
// Light from the top left: `shine` and `shade` are filled areas that follow the form (cast shadow under each collar, dark right side), under the rim, with no gradient or id.
type PieceShape = { body: string; details?: string; slit?: string; shine: string; shade: string; extra?: "eye" | "crown" };
const CYBER_SHAPES: Record<string, PieceShape> = {
  // Large round head, collar wider than it, narrow neck and flared skirt: the dark outline melts into a dark square, a thin pawn would look smaller there, and a thick neck would make it a single block.
  P: { body: "M13.3 12.9A5.6 5.6 0 1 1 18.7 12.9H22.4V15H18.9C19.1 19.6 20.5 23.2 24.4 25.4H7.6C11.5 23.2 12.9 19.6 13.1 15H9.6V12.9Z", details: "M10.2 13H21.8", shine: "M14.3 4.09C11.9 5.19 11.1 7.79 11.9 10.19C12.3 7.99 13.2 6.09 15.2 4.39ZM14.3 17.2C14.1 20.8 12.5 23 10.2 24.6H12.1C14.3 22.8 15 20.4 15 17.2Z", shade: "M17.9 2.73A5.6 5.6 0 0 1 18.7 12.9H16.6C19.4 10.59 20.1 6.49 17.9 2.73ZM18.7 12.9H22.4V15H17.9ZM13.1 15H18.9L19 16.3C17.4 17 14.4 16.9 13 16.2ZM18.9 15C19.1 19.6 20.5 23.2 24.4 25.4H18.8C17.9 22.4 17.4 19 17.4 15Z" },
  R: { body: "M9 5h3.6v2.8h2.2V5h2.4v2.8h2.2V5H23v7l-2.6 2C20.3 18.5 21 22.6 23.6 25.4H8.4C11 22.6 11.7 18.5 11.6 14L9 12z", details: "M11.8 14.2h8.4", shine: "M10.2 6.2H11.2C11 8.4 11 9.8 11.4 11.6C10.4 11.2 10.2 10.4 10.2 9.4ZM13 16.8C13 20 12.2 22.6 10.6 24.6H12.2C13.4 22.4 13.9 19.8 13.8 16.8Z", shade: "M19.4 7.8V5H23V12L20.4 14H17.8C19 12 19.6 10 19.4 7.8ZM11.6 14H20.4V15.3C17.6 16 14.4 16 11.6 15.3ZM20.4 14C20.3 18.5 21 22.6 23.6 25.4H18.8C18 22 17.7 18 17.8 14Z" },
  // The slit of the mitre starts from its edge, as on a wooden bishop.
  B: { body: "M13.2 17.2C11.7 16.2 10.3 14.9 10.3 13C10.3 10.1 12.4 7.99 15.1 5.99A2 2 0 1 1 16.9 5.99C19.6 7.99 21.7 10.1 21.7 13C21.7 14.9 20.3 16.2 18.8 17.2H22.4V19.3H18.9C19.1 22.1 20.5 24 23.6 25.4H8.4C11.5 24 12.9 22.1 13.1 19.3H9.6V17.2Z", details: "M10.2 17.3H21.8", slit: "M16.4 13.2L20.1 9.2", shine: "M13.6 9.2C11.4 10.8 11.1 13.2 12.1 15.2C12.1 13 12.7 11 14.2 9ZM14.2 21.2C14 23 12.5 24 11.2 24.8H13C14.3 23.9 15 23 15 21.2Z", shade: "M16.9 5.99C19.6 7.99 21.7 10.1 21.7 13C21.7 14.9 20.3 16.2 18.8 17.2H16.2C19.3 15.2 19.9 11.2 16.9 5.99ZM18.8 17.2H22.4V19.3H17.9ZM13.1 19.3H18.9L19 20.4C17.4 21 14.6 21 13 20.4ZM18.9 19.3C19.1 22.1 20.5 24 23.6 25.4H18.8C17.9 24 17.4 22 17.4 19.3Z" },
  // The crown stays within the width of the base, like every other piece.
  Q: { body: `M9.4 18L7.6 9.2A1.25 1.25 0 1 1 8.9 8.9L11.4 13L11.4 6.3A1.25 1.25 0 1 1 12.6 6.3L14.6 12.2L15.4 4.9A1.25 1.25 0 1 1 16.6 4.9L17.4 12.2L19.4 6.3A1.25 1.25 0 1 1 20.6 6.3L20.6 13L23.1 8.9A1.25 1.25 0 1 1 24.4 9.2L22.6 18${ROYAL_BODY}`, details: "M9.6 18.1H22.4", shine: `M9.6 11.4L10.9 14C10.7 15 10.8 16 11.2 17H10.2Z${ROYAL_SHINE}`, shade: `M20.6 13L23.1 8.9L24.4 9.2L22.6 18H18.6C19.8 15.8 20.4 14.6 20.6 13Z${ROYAL_SHADE}`, extra: "crown" },
  K: { body: `M14.6 1.4H17.4V3.6H20.2V6.2H17.4V8.2C20.4 8.4 22.6 9.2 23.4 10.6H25.6V12.6H24.8L22 18${ROYAL_BODY}L7.2 12.6H6.4V10.6H8.6C9.4 9.2 11.6 8.4 14.6 8.2V6.2H11.8V3.6H14.6Z`, details: "M9.6 18.1H22.4M8 12.4H24", shine: `M9.4 14.4L10.9 17.2H12C11.2 16.2 10.9 15.3 10.7 14.5ZM13.6 9.2C11.6 9.5 10.4 10 9.8 10.8H11.2C11.8 10.2 12.6 9.7 13.6 9.2Z${ROYAL_SHINE}`, shade: `M16.6 1.4H17.4V3.6H20.2V6.2H17.4V8.2H16.6ZM17.4 8.2C20.4 8.4 22.6 9.2 23.4 10.6H25.6V12.6H24.8L22 18H18.4C20.4 14.4 20.4 10.6 17.4 8.2ZM8 12.6H24L23.4 13.7C18.6 14.4 13.4 14.4 8.5 13.6Z${ROYAL_SHADE}` },
  N: { body: "M10 23C11.54 19.6 15.34 18.4 15.71 14.8C14.39 15.9 12.87 16.3 11.54 17.2C10.49 17.9 9.45 18.7 8.3 18.4C6.97 18 6.4 16.9 6.5 15.5C6.5 14.3 8.3 13.6 9.06 12.4C9.82 10.6 10.59 8.2 12.48 6.8L12.67 3.4 15.34 5.6C21.04 5.4 24.84 10.2 24.64 16.4C24.55 19 24.07 21.2 22.2 23H23.6V25.4H8.4V23Z", details: KNIGHT_MARKS, shine: "M12.48 6.8C10.59 8.2 9.82 10.6 9.06 12.4C8.68 13.2 7.92 13.7 7.35 14.2L7.83 14.5C9.25 14.3 10.39 13.6 10.96 12.2C11.54 10.6 12.11 8.9 13.81 7.6ZM18 16.6C17.05 18.8 14.95 19.9 13.72 22.3C15.71 21.2 18 19.6 18 16.6Z", shade: "M16.66 6C21.04 6.2 24.46 10.6 24.26 16.4C24.17 19 23.7 21 21.9 23H17.2C20.66 20.4 21.89 17.6 21.61 14.4C21.32 11 19.71 7.8 16.66 6ZM15.71 14.8C17.23 13.8 18.19 13 18.56 12C18.95 14.6 17.61 17 15.34 18.6C14.29 19.3 13.43 20 12.48 21.2C13.25 18.8 15.34 18 15.71 14.8ZM6.79 17.1C7.73 17.7 9.63 17.4 11.15 16.4C12.48 15.6 14.39 15.2 15.71 14.2V14.8C14.39 15.9 12.87 16.3 11.54 17.2C10.49 17.9 9.45 18.7 8.3 18.4C7.54 18.1 6.97 17.7 6.79 17.1ZM20.4 23H23.6V25.4H19.8Z", extra: "eye" },
};

/** Full outline of each piece (base included), for miniatures: they draw the same silhouettes as the board, so the two never diverge. */
export const PIECE_OUTLINES: Record<string, string> = Object.fromEntries(
  Object.entries(CYBER_SHAPES).map(([kind, shape]) => [kind, `${shape.body}${CYBER_BASE}`]),
);

const CYBER_PALETTE = {
  w: { fill: "#93aec5", rim: "#e9f3fa", shine: "#dfe7ee", shade: "#849db1", detail: "#eff3f6" },

  b: { fill: "#1a212b", rim: "#8fb4d6", shine: "#7d93ab", shade: "#05070a", detail: "#8fb4d6" },
} as const;

/** The knight's full shapes and colours, reused by Galahad's avatar. */
export const BOARD_KNIGHT = { shape: { body: PIECE_OUTLINES.N, shine: `${CYBER_SHAPES.N.shine}${BASE_SHINE}`, shade: `${CYBER_SHAPES.N.shade}${BASE_SHADE}` }, colors: CYBER_PALETTE };

const CYBER_VIEW = "0 0 32 32";
/** Top of the outline of the king and of the pawn (the base is common, at 29.5). */
const CYBER_TOP = { K: 1.4, P: 2.4 };
/** Visible height (out of 32) of the king and of the pawn. The others share the king's scale, so they step down as in a classic set: queen and bishop, knight, rook. */
const KING_HEIGHT = 27.5;
const PAWN_HEIGHT = 22.9;
/** Bottom of the outline, common to all the pieces. */
const CYBER_BOTTOM = 30.8;
/** Height of the knight on the board relative to its drawing: Galahad's avatar takes it too, so both knights keep the same proportions. */
export const KNIGHT_SQUASH = KING_HEIGHT / (CYBER_BOTTOM - (CYBER_TOP.K - 1.3));
/** Common horizontal scale (all bases have the same width): the pawn, smaller, follows its height. */
const SHARED_WIDTH = 1;
const CYBER_STRETCH = 1.1;
/** Places the drawing of a piece in its 32 × 32 square: its height, its width and the common baseline. Whatever draws a piece at the board's proportions takes it too. */
export function pieceTransform(kind: string): string {
  // 1.3 outline on both sides. Every piece stands on the same baseline, that of a king centred in the square.
  const top = CYBER_TOP[kind === "P" ? "P" : "K"] - 1.3;
  const scale = (kind === "P" ? PAWN_HEIGHT : KING_HEIGHT) / (CYBER_BOTTOM - top);
  return `translate(16 ${16 + KING_HEIGHT / 2}) scale(${kind === "P" ? scale * CYBER_STRETCH : SHARED_WIDTH} ${scale}) translate(-16 ${-CYBER_BOTTOM})`;
}
function renderCyberPiece(kind: string, color: "w" | "b", view = CYBER_VIEW) {
  const shape = CYBER_SHAPES[kind];
  const isWhite = color === "w";
  const pal = CYBER_PALETTE[color];
  // Colours of the application theme (--pc-* in styles/), falling back on the original steel.
  const c = (name: keyof typeof pal) => `var(--pc-${color}-${name}, ${pal[name]})`;
  const outlineColor = "var(--pc-outline, #0a1018)";
  const accent = c("rim");
  const outline = PIECE_OUTLINES[kind];
  const detail = c("detail");

  return (props?: { svgStyle?: React.CSSProperties }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={view} width="100%" height="100%" style={props?.svgStyle} aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
      <g transform={pieceTransform(kind)}>
      {/* Dark outer outline + light thread: the piece stays readable on light and dark squares alike */}
      <path d={outline} fill="none" style={{ stroke: outlineColor, strokeWidth: "var(--pc-outline-w, 2.6)" }} />
      <path d={outline} style={{ fill: c("fill") }} />
      <g style={{ opacity: "var(--pc-volume, 1)" }}><path d={`${shape.shade}${BASE_SHADE}`} style={{ fill: c("shade") }} /><path d={`${shape.shine}${BASE_SHINE}`} style={{ fill: c("shine") }} /></g>
      <path d={outline} fill="none" style={{ stroke: accent }} strokeWidth="1.1" />
      {shape.details && <path d={shape.details} fill="none" style={{ stroke: detail }} strokeWidth="0.8" />}
      {shape.slit && <path d={shape.slit} fill="none" style={{ stroke: detail }} strokeWidth="1.1" />}
      {kind === "N" && <path d={KNIGHT_LIPS} fill="none" style={{ stroke: detail }} strokeWidth={KNIGHT_LIPS_WIDTH} />}
      {shape.extra === "crown" && [[8, 8], [12, 5.2], [16, 3.8], [20, 5.2], [24, 8]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="1.1" style={{ fill: accent }} />)}
      {shape.extra === "eye" && <path d={KNIGHT_EYE} style={{ fill: accent, stroke: isWhite ? c("shade") : outlineColor }} strokeWidth="0.4" />}
      </g>
    </svg>
  );
}

let metallicPieces: PieceRenderObject | null = null;

/** The theme's piece set, created only once: react-chessboard takes each function for a component type, a new instance would remount all the pieces. */
export function boardPiecesForTheme(theme: BoardPieceTheme): PieceRenderObject {
  if (theme !== "excalibur") return defaultPieces;
  metallicPieces ??= Object.fromEntries(
    Object.keys(CYBER_SHAPES).flatMap((kind) => [
      [`w${kind}`, renderCyberPiece(kind, "w")],
      [`b${kind}`, renderCyberPiece(kind, "b")],
    ]),
  );
  return metallicPieces;
}
