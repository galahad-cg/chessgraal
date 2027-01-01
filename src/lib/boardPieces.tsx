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
export const KNIGHT_EYE = "M11.89 12.6L13.46 9.9 17.12 10.6 16.34 12.3 13.38 12.8Z";
/** Drawn lines of the knight: base, nostril, brow. */
export const KNIGHT_MARKS = "M9.8 23.1H22.2M8.3 14.7l.7-.6M16.85 10.4L20.66 8.8";
/** Its closed mouth, a fine slit in the muzzle (a horse has no chin). Apart from the marks: Galahad's mouth moves. */
export const KNIGHT_LIPS = "M7.35 16.7Q8.88 16.5 10.11 15.7";
/** Thickness of the closed mouth, finer than the marks: the same on the board, on Galahad and in the icons. */
export const KNIGHT_LIPS_WIDTH = 0.4;
/** Light and shadow of the base, common to the six pieces. */
const BASE_SHADE = "M20.6 25.2H23C24.1 25.4 25.1 26 25.2 26.9L25.5 29.5H19.8C20.6 28.2 20.8 26.6 20.6 25.2Z";
const BASE_SHINE = "M8.8 26.3C8 26.6 7.8 27.4 7.7 28.6H8.6C8.6 27.6 8.8 26.9 9.6 26.3Z";
/** Band and short foot of the queen and the king, from the right of the crown to its left: no neck, so their silhouettes differ from the bishop's and the pawn's. */
const ROYAL_BODY = "H23.4V22.4H22.4C22.5 23.6 23 24.6 23.9 25.4H8.1C9 24.6 9.5 23.6 9.6 22.4H8.6V20";
const ROYAL_SHADE = "M18.6 20H23.4V22.4H18.2ZM9.6 22.4H22.4L22.5 23.3C18 23.9 14 23.9 9.5 23.3Z";
/** The queen's five pearls: each stands on the axis of its spike, slanted or not. */
const QUEEN_PEARLS = [[4.6, 8.4], [10.1, 5], [16, 3.6], [21.9, 5], [27.4, 8.4]];
// Light from the top left: `shine` and `shade` are filled areas that follow the form (cast shadow under each collar, dark right side), under the rim, with no gradient or id.
type PieceShape = { body: string; details?: string; slit?: string; shine: string; shade: string; extra?: "eye" | "crown" };
const CYBER_SHAPES: Record<string, PieceShape> = {
  // Large round head, collar wider than it, narrow neck and flared skirt: the dark outline melts into a dark square, a thin pawn would look smaller there, and a thick neck would make it a single block.
  P: { body: "M13.3 12.9A5.6 5.6 0 1 1 18.7 12.9H22.4V15H18.9C19.1 19.6 20.5 23.2 24.4 25.4H7.6C11.5 23.2 12.9 19.6 13.1 15H9.6V12.9Z", details: "M10.2 13H21.8", shine: "M14.3 4.09C11.9 5.19 11.1 7.79 11.9 10.19C12.3 7.99 13.2 6.09 15.2 4.39ZM14.3 17.2C14.1 20.8 12.5 23 10.2 24.6H12.1C14.3 22.8 15 20.4 15 17.2Z", shade: "M17.9 2.73A5.6 5.6 0 0 1 18.7 12.9H16.6C19.4 10.59 20.1 6.49 17.9 2.73ZM18.7 12.9H22.4V15H17.9ZM13.1 15H18.9L19 16.3C17.4 17 14.4 16.9 13 16.2ZM18.9 15C19.1 19.6 20.5 23.2 24.4 25.4H18.8C17.9 22.4 17.4 19 17.4 15Z" },
  R: { body: "M9 5h3.6v2.8h2.2V5h2.4v2.8h2.2V5H23v7l-2.6 2C20.3 18.5 21 22.6 23.6 25.4H8.4C11 22.6 11.7 18.5 11.6 14L9 12z", details: "M11.8 14.2h8.4", shine: "M10.2 6.2H11.2C11 8.4 11 9.8 11.4 11.6C10.4 11.2 10.2 10.4 10.2 9.4ZM13 16.8C13 20 12.2 22.6 10.6 24.6H12.2C13.4 22.4 13.9 19.8 13.8 16.8Z", shade: "M19.4 7.8V5H23V12L20.4 14H17.8C19 12 19.6 10 19.4 7.8ZM11.6 14H20.4V15.3C17.6 16 14.4 16 11.6 15.3ZM20.4 14C20.3 18.5 21 22.6 23.6 25.4H18.8C18 22 17.7 18 17.8 14Z" },
  // A tall pointed drop on a low collar, so that it is not taken for the pawn's ball. The slit of the mitre starts from its edge, as on a wooden bishop.
  B: { body: "M12.6 19.2C11.3 18 10.5 15.6 10.5 13.4C10.5 10 13.75 8.64 15.25 5.44A1.45 1.45 0 1 1 16.75 5.44C18.25 8.64 21.5 10 21.5 13.4C21.5 15.6 20.7 18 19.4 19.2H22.4V21.3H20.2C20.4 22.9 21.8 24.2 23.8 25.4H8.2C10.2 24.2 11.6 22.9 11.8 21.3H9.6V19.2Z", details: "M10.2 19.3H21.8", slit: "M16.3 13.9L19.8 9.8", shine: "M14.1 8.8C11.5 11 11.4 13.8 12.3 16C12.3 13.4 13 11.4 14.7 8.6Z", shade: "M16.75 5.44C18.25 8.64 21.5 10 21.5 13.4C21.5 15.6 20.7 18 19.4 19.2H16.8C19.1 17.2 19.7 11.6 16.75 5.44ZM19.4 19.2H22.4V21.3H19.2ZM11.8 21.3H20.2L20.3 22.4C17.4 23 14.6 23 11.7 22.4ZM20.2 21.3C20.4 22.9 21.8 24.2 23.8 25.4H18.8C17.9 24.4 17.4 23 17.4 21.3Z" },
  // The widest piece, a pointed crown straight on its foot.
  Q: { body: `M9 20L4.47 9.59A1.2 1.2 0 1 1 5.73 8.79L9 13L9.51 6.05A1.2 1.2 0 1 1 10.99 5.8L13.4 11.6L15.25 4.54A1.2 1.2 0 1 1 16.75 4.54L18.6 11.6L21.01 5.8A1.2 1.2 0 1 1 22.49 6.05L23 13L26.27 8.79A1.2 1.2 0 1 1 27.53 9.59L23 20${ROYAL_BODY}`, details: "M9.2 20.1H22.8", shine: "M7.8 13.6C8.7 14 9.2 14.6 9.4 15.4C9.5 16.7 10 17.8 10.8 18.8H10.1Z", shade: `M23 13L26.4 9.8L27.2 10L23 20H18.4C20.6 18 22.2 15.6 23 13Z${ROYAL_SHADE}`, extra: "crown" },
  // Two round lobes parted by a deep notch under the cross: round where the queen is pointed, and never a single block.
  K: { body: `M14.7 1.4H17.3V3.6H19.9V6.1H17.3V12.6C18.9 9.2 26.9 8.3 26.9 13.6C26.9 16.6 23.9 17.8 23 20${ROYAL_BODY}H9C8.1 17.8 5.1 16.6 5.1 13.6C5.1 8.3 13.1 9.2 14.7 12.6V6.1H12.1V3.6H14.7Z`, details: "M9.2 20.1H22.8", shine: "M10.6 10.6C7.8 10.3 6.4 11.5 6.4 13.6C6.4 15.1 7.6 16.1 8.6 17.2C8 14.6 8.4 12.2 10.6 10.6Z", shade: `M23.4 10.1C25.7 10.3 26.9 11.4 26.9 13.6C26.9 16.6 23.9 17.8 23 20H18.8C22.6 18 25 14 23.4 10.1Z${ROYAL_SHADE}` },
  N: { body: "M10 23C11.54 19.6 15.34 18.4 15.71 14.8C14.39 15.9 12.87 16.3 11.54 17.2C10.49 17.9 9.45 18.7 8.3 18.4C6.97 18 6.4 16.9 6.5 15.5C6.5 14.3 8.3 13.6 9.06 12.4C9.82 10.6 10.59 8.2 12.48 6.8L12.67 3.4 15.34 5.6C21.04 5.4 24.84 10.2 24.64 16.4C24.55 19 24.07 21.2 22.2 23H23.6V25.4H8.4V23Z", details: KNIGHT_MARKS, shine: "M12.48 6.8C10.59 8.2 9.82 10.6 9.06 12.4C8.68 13.2 7.92 13.7 7.35 14.2L7.83 14.5C9.25 14.3 10.39 13.6 10.96 12.2C11.54 10.6 12.11 8.9 13.81 7.6ZM18 16.6C17.05 18.8 14.95 19.9 13.72 22.3C15.71 21.2 18 19.6 18 16.6Z", shade: "M16.66 6C21.04 6.2 24.46 10.6 24.26 16.4C24.17 19 23.7 21 21.9 23H17.2C20.66 20.4 21.89 17.6 21.61 14.4C21.32 11 19.71 7.8 16.66 6ZM15.71 14.8C17.23 13.8 18.19 13 18.56 12C18.95 14.6 17.61 17 15.34 18.6C14.29 19.3 13.43 20 12.48 21.2C13.25 18.8 15.34 18 15.71 14.8ZM6.79 17.1C7.73 17.7 9.63 17.4 11.15 16.4C12.48 15.6 14.39 15.2 15.71 14.2V14.8C14.39 15.9 12.87 16.3 11.54 17.2C10.49 17.9 9.45 18.7 8.3 18.4C7.54 18.1 6.97 17.7 6.79 17.1ZM20.4 23H23.6V25.4H19.8Z", extra: "eye" },
};

/** The slit of the bishop's mitre: without it, a miniature of the bishop is only a drop. */
export const BISHOP_SLIT = CYBER_SHAPES.B.slit;

/** Full outline of each piece (base included), for miniatures: they draw the same silhouettes as the board, so the two never diverge. */
export const PIECE_OUTLINES: Record<string, string> = Object.fromEntries(
  Object.entries(CYBER_SHAPES).map(([kind, shape]) => [kind, `${shape.body}${CYBER_BASE}`]),
);

/** Light and shadow of each piece, base included, to lay over its outline. */
export const PIECE_RELIEF: Record<string, { shine: string; shade: string }> = Object.fromEntries(
  Object.entries(CYBER_SHAPES).map(([kind, shape]) => [kind, { shine: `${shape.shine}${BASE_SHINE}`, shade: `${shape.shade}${BASE_SHADE}` }]),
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
/** Visible height (out of 32) of the king and of the pawn. The others share the king's scale, so they step down as in the classic set, to within two percent of a square: king, queen, bishop, knight, rook. */
const KING_HEIGHT = 25.7;
const PAWN_HEIGHT = 22.9;
/** Bottom of the outline, common to all the pieces. */
const CYBER_BOTTOM = 30.8;
/** Common horizontal scale (all bases have the same width): change it with KING_HEIGHT, or the knight and Galahad change shape. The pawn follows its own height. */
const SHARED_WIDTH = 0.9345;
/** Height of the knight on the board relative to its width, compared with its drawing: Galahad's avatar takes it too, so both knights keep the same proportions. */
export const KNIGHT_SQUASH = KING_HEIGHT / (CYBER_BOTTOM - (CYBER_TOP.K - 1.3)) / SHARED_WIDTH;
/** Width of the pawn relative to its height, compared with its drawing: slim enough next to the other pieces without losing height. */
const PAWN_STRETCH = 0.99;
/** Places the drawing of a piece in its 32 × 32 square: its height, its width and the common baseline. Whatever draws a piece at the board's proportions takes it too. */
export function pieceTransform(kind: string): string {
  // 1.3 outline on both sides. Every piece stands on the same baseline, that of a king centred in the square.
  const top = CYBER_TOP[kind === "P" ? "P" : "K"] - 1.3;
  const scale = (kind === "P" ? PAWN_HEIGHT : KING_HEIGHT) / (CYBER_BOTTOM - top);
  return `translate(16 ${16 + KING_HEIGHT / 2}) scale(${kind === "P" ? scale * PAWN_STRETCH : SHARED_WIDTH} ${scale}) translate(-16 ${-CYBER_BOTTOM})`;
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
      {shape.extra === "crown" && QUEEN_PEARLS.map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="1.05" style={{ fill: accent }} />)}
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
