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

/** “Excalibur” set (metallic): the knight has the head of the coach (32 grid), light steel or anthracite body, highlights and shadows in solid strokes. */
export const KNIGHT_PATH = "M7 29.5L7.3 26.9C7.4 26 8.4 25.4 9.5 25.2C10.5 22.5 12.2 21 13.6 19.6C12 19.8 10.2 20.8 8.4 20.4C6.4 20 5.2 18.4 5.6 16.8C6 15.2 8.2 13.6 10 11.2C11 9.6 11.6 8 12.2 6L13.8 3.8 15.4 5.9C18 5.2 21 6.2 23 9C26 13 26.6 19 24.4 25C25.4 25.2 25.8 25.8 25.8 26.9L26 29.5Z";
const CYBER_BASE = "M6.5 29.5L6.8 26.9C6.9 26 7.9 25.4 9 25.2H23C24.1 25.4 25.1 26 25.2 26.9L25.5 29.5Z";
/** Collar, narrow waist and spread skirt of the queen and the king (the other pieces spread the same way), from the right of the crown to its left. */
const ROYAL_BODY = "H22.6V20H20C20.3 22.4 21.6 24.2 23.6 25.4H8.4C10.4 24.2 11.7 22.4 12 20H9.4V18";
// shine = light highlight (left side), shade = shadow (right side): the metal effect is made of solid strokes, with no gradient or id.
type PieceShape = { body: string; details?: string; shine?: string; shade?: string; extra?: "eye" | "crown" };
/** Galahad's bust: the avatar and the icons. */
const GALAHAD = { body: KNIGHT_PATH, details: "M16 14L20.5 12M12.6 19.8L18 18 24.4 20M11 25h13M13 22.4h11", shine: "M13 8.2C12.4 10.6 11.2 12.6 9.4 14.6M11.6 17.4c.8-1 1.6-1.8 2.6-2.4", shade: "M19.6 8.4C22.6 10.2 23.8 16 22.4 22.2" };
const CYBER_SHAPES: Record<string, PieceShape> = {
  P: { body: "M13.4 12.4A4.9 4.9 0 1 1 18.6 12.4H21.6V14.6H19.2C19.5 18.8 20.6 22.8 23.6 25.4H8.4C11.4 22.8 12.5 18.8 12.8 14.6H10.4V12.4Z", details: "M11 12.5H21", shine: "M13.4 6.4c-.9.7-1.3 1.6-1.2 2.8M13.6 17.4c-.3 2-.9 3.9-1.9 5.6", shade: "M18.8 9.2c.1 1.1-.3 1.8-.9 2.2M18.4 17.4c.3 2 .9 3.9 1.9 5.6" },
  R: { body: "M9 5h3.6v2.8h2.2V5h2.4v2.8h2.2V5H23v7l-2.6 2C20.3 18.5 21 22.6 23.6 25.4H8.4C11 22.6 11.7 18.5 11.6 14L9 12z", details: "M11.8 14.2h8.4", shine: "M10.7 6.8v3.4M13 16.8c-.1 2.4-.6 4.6-1.5 6.4", shade: "M21.3 6.8v3.4M19 16.8c.1 2.4.6 4.6 1.5 6.4" },
  B: { body: "M13 17.4C11.4 16.4 10.4 15 10.4 13.2C10.4 10.4 12.6 7.9 15.1 5.9A1.8 1.8 0 1 1 16.9 5.9C19.4 7.9 21.6 10.4 21.6 13.2C21.6 15 20.6 16.4 19 17.4H21.6V19.6H19.4C19.6 22 21 24.2 23.6 25.4H8.4C11 24.2 12.4 22 12.6 19.6H10.4V17.4Z", details: "M14.6 9.6l3.4 3.8M11 17.5H21", shine: "M12.6 11.8v2.6M13.6 21.4c-.3 1-.8 1.8-1.4 2.5", shade: "M19.4 11.8v2.6M18.4 21.4c.3 1 .8 1.8 1.4 2.5" },
  Q: { body: `M9.4 18L5 9.4A1.5 1.5 0 1 1 6.6 8.8L10.7 13V6.5A1.5 1.5 0 1 1 12 6.4L14.4 12.2L15.4 5.1A1.5 1.5 0 1 1 16.6 5.1L17.6 12.2L20 6.4A1.5 1.5 0 1 1 21.3 6.5V13L25.4 8.8A1.5 1.5 0 1 1 27 9.4L22.6 18${ROYAL_BODY}`, details: "M9.6 18.1H22.4", shine: "M10.4 15l.5 1.2M13.3 21.4c-.3 1-.8 1.8-1.4 2.5", shade: "M21.6 15l-.5 1.2M18.7 21.4c.3 1 .8 1.8 1.4 2.5", extra: "crown" },
  K: { body: `M14.6 1.4H17.4V3.6H20.2V6.2H17.4V8.2C20.4 8.4 22.6 9.2 23.4 10.6H25.6V12.6H24.8L22 18${ROYAL_BODY}L7.2 12.6H6.4V10.6H8.6C9.4 9.2 11.6 8.4 14.6 8.2V6.2H11.8V3.6H14.6Z`, details: "M9.6 18.1H22.4M8 12.4H24", shine: "M10 14.2l1 2M13.3 21.4c-.3 1-.8 1.8-1.4 2.5", shade: "M22 14.2l-1 2M18.7 21.4c.3 1 .8 1.8 1.4 2.5" },
  // Galahad's head, on the collar and the base of the other pieces.
  N: { ...GALAHAD, body: "M13 21.2C13 20.6 13.2 20.1 13.6 19.6C12 19.8 10.2 20.8 8.4 20.4C6.4 20 5.2 18.4 5.6 16.8C6 15.2 8.2 13.6 10 11.2C11 9.6 11.6 8 12.2 6L13.8 3.8 15.4 5.9C18 5.2 21 6.2 23 9C25.8 12.8 26.2 17.6 23.2 21.2H24.4V23.2H22C22.3 24.2 22.8 24.9 23.6 25.4H8.4C10.6 25 11.9 24.2 12.4 23.2H10.8V21.2Z", details: "M16 14L20.5 12M11.4 21.3H23.8", shade: "M19.6 8.4C22.4 10.2 23.6 14.4 22.2 18.4", extra: "eye" },
};

/** Full outline of each piece (base included), for miniatures: they draw the same silhouettes as the board, so the two never diverge. */
export const PIECE_OUTLINES: Record<string, string> = Object.fromEntries(
  Object.entries(CYBER_SHAPES).map(([kind, shape]) => [kind, `${shape.body}${CYBER_BASE}`]),
);

const CYBER_PALETTE = {
  w: { fill: "#93aec5", rim: "#e9f3fa", shine: "#dfe7ee", shade: "#849db1", detail: "#eff3f6" },

  b: { fill: "#1a212b", rim: "#8fb4d6", shine: "#7d93ab", shade: "#05070a", detail: "#8fb4d6" },
} as const;

/** Galahad's strokes and the pieces' colours, for his avatar. */
export const BOARD_KNIGHT = { shape: GALAHAD, colors: CYBER_PALETTE };

const CYBER_VIEW = "0 0 32 32";
/** Top of each piece's outline (the base is common, at 29.5): used to put them at the same height, centred in the square. */
const CYBER_TOP: Record<string, number> = { P: 3.4, R: 5, B: 2.5, Q: 2.2, K: 1.4, N: 3.8 };
/** Visible height (out of 32): all pieces alike, the pawn a bit shorter, as on chess.com. */
const PIECE_HEIGHT = 27.5;
const PAWN_HEIGHT = 24;
/** Common horizontal scale (all bases have the same width): without it, the rook, being less tall, stood out wider than the others. The pawn, smaller, follows its height. */
const SHARED_WIDTH = 1;
const CYBER_STRETCH = 1.1;
function renderCyberPiece(kind: string, color: "w" | "b", view = CYBER_VIEW, stretch = CYBER_STRETCH) {
  const shape = CYBER_SHAPES[kind];
  const isWhite = color === "w";
  const pal = CYBER_PALETTE[color];
  // Colours of the application theme (--pc-* in styles/), falling back on the original steel.
  const c = (name: keyof typeof pal) => `var(--pc-${color}-${name}, ${pal[name]})`;
  const outlineColor = "var(--pc-outline, #0a1018)";
  const accent = c("rim");
  const outline = PIECE_OUTLINES[kind];
  const detail = c("detail");
  // 1.3 outline on both sides: the piece is scaled on its height, then set on the same baseline (that of a centred piece): the shorter pawn therefore has the same space at the bottom.
  const top = CYBER_TOP[kind] - 1.3;
  const bottom = 30.8;
  const scale = (kind === "P" ? PAWN_HEIGHT : PIECE_HEIGHT) / (bottom - top);

  return (props?: { svgStyle?: React.CSSProperties }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={view} width="100%" height="100%" style={props?.svgStyle} aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
      <g transform={`translate(16 ${16 + PIECE_HEIGHT / 2}) scale(${kind === "P" ? scale * stretch : SHARED_WIDTH} ${scale}) translate(-16 ${-bottom})`}>
      {/* Dark outer outline + light thread: the piece stays readable on light and dark squares alike */}
      <path d={outline} fill="none" style={{ stroke: outlineColor, strokeWidth: "var(--pc-outline-w, 2.6)" }} />
      <path d={outline} style={{ fill: c("fill"), stroke: accent }} strokeWidth="1.1" />
      {shape.shade && <path d={shape.shade} fill="none" style={{ stroke: c("shade"), strokeWidth: "var(--pc-shade-w, 2.4)" }} />}
      {shape.shine && <path d={shape.shine} fill="none" style={{ stroke: c("shine"), strokeWidth: "var(--pc-shine-w, 1.8)" }} />}
      {shape.details && <path d={shape.details} fill="none" style={{ stroke: detail }} strokeWidth="0.8" />}
      {shape.extra === "crown" && [[5.3, 7.9], [11.2, 5.1], [16, 3.7], [20.8, 5.1], [26.7, 7.9]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="1.3" style={{ fill: accent }} />)}
      {shape.extra === "eye" && <path d="M9.9 16.2L12.4 13.1 18 14 16.9 15.8 12.1 16.3Z" style={{ fill: accent, stroke: isWhite ? c("shade") : outlineColor }} strokeWidth="0.4" />}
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
