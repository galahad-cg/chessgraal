import type { PieceRenderObject } from "react-chessboard";
import { defaultPieces } from "react-chessboard";
import { L } from "./hints/core";

export type BoardPieceTheme = "table-ronde" | "excalibur";

export const BOARD_PIECE_THEME_OPTIONS: Array<{
  value: BoardPieceTheme;
  label: string;
}> = [
  { value: "excalibur", get label() { return L("Excalibur (par défaut)", "Excalibur (default)"); } },
  { value: "table-ronde", get label() { return L("Table ronde", "Round Table"); } },
];

/** Old keys saved in the browser, before the chivalric names. */
const LEGACY_PIECE_THEMES: Record<string, BoardPieceTheme> = { metallic: "excalibur", galahad: "excalibur", classic: "table-ronde" };
export const migratePieceTheme = (value: unknown): unknown => (typeof value === "string" ? LEGACY_PIECE_THEMES[value] ?? value : value);

export function isBoardPieceTheme(value: unknown): value is BoardPieceTheme {
  return BOARD_PIECE_THEME_OPTIONS.some((theme) => theme.value === value);
}

/** “Excalibur” set (metallic): same silhouette as the coach's knight (32 grid), light steel or anthracite body, highlights and shadows in solid strokes. */
const KNIGHT_PATH = "M7 29.5L7.3 26.9C7.4 26 8.4 25.4 9.5 25.2C10.5 22.5 12.2 21 13.6 19.6C12 19.8 10.2 20.8 8.4 20.4C6.4 20 5.2 18.4 5.6 16.8C6 15.2 8.2 13.6 10 11.2C11 9.6 11.6 8 12.2 6L13.8 3.8 15.4 5.9C18 5.2 21 6.2 23 9C26 13 26.6 19 24.4 25C25.4 25.2 25.8 25.8 25.8 26.9L26 29.5Z";
const CYBER_BASE = "M6.5 29.5L6.8 26.9C6.9 26 7.9 25.4 9 25.2H23C24.1 25.4 25.1 26 25.2 26.9L25.5 29.5Z";
// shine = light highlight (left side), shade = shadow (right side): the metal effect is made of solid strokes, with no gradient or id.
const CYBER_SHAPES: Record<string, { body: string; details?: string; shine?: string; shade?: string; extra?: "eye" | "crown" }> = {
  P: { body: "M16 2.8a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12.8 11.8h6.4l1 3.8c2.2 1.3 3.5 4.1 3.5 9.6H8.3c0-5.1 1.3-7.9 3.5-9.6z", details: "M11.8 18.4h8.4", shine: "M13.4 5.8c-.9.7-1.3 1.6-1.2 2.8M11 18.4c-1 1.4-1.4 3.4-1.4 5.4", shade: "M18.8 8.6c.1 1.1-.3 2-1 2.7M21 18.4c1 1.4 1.4 3.4 1.4 5.4" },
  R: { body: "M9 5h3.6v2.8h2.2V5h2.4v2.8h2.2V5H23v7l-2.6 2 .9 11.2H10.7l.9-11.2L9 12z", details: "M10.8 15.5h10.4", shine: "M10.7 6.8v3.4M12.3 17l-.9 6.6", shade: "M21.3 6.8v3.4M19.7 17l.9 6.6" },
  B: { body: "M16 2.4a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4zM16 6.2c3.4 2.6 5.4 5.4 5.4 8.2 0 1.9-1 3.3-2.6 4.2 2.4 1.2 3.8 3.1 4 7.1H9.2c.2-3.7 1.6-5.6 4-7.1-1.6-.9-2.6-2.3-2.6-4.2 0-2.8 2-5.6 5.4-8.2z", details: "M14.4 10.4l3.4 3.8M12.6 19.4h6.8", shine: "M12.9 12.4v2.8", shade: "M19.2 12.4v2.8" },
  Q: { body: "M6.4 5.9l4.2 6L12.4 3.5l3.6 7.2 3.6-7.2 1.8 8.4 4.2-6-2.4 19.3H8.8z", details: "M9.8 19.1h12.4", shine: "M11.6 15.8l-.6 5", shade: "M20.4 15.8l.6 5", extra: "crown" },
  K: { body: "M14.8 1.6h2.4v1.6h2v2.2h-2v2.2c3.3 0 7.6 1.6 7.6 5.4 0 2.4-1.6 3.8-3.2 4.6 1.8 1.4 2.4 3.9 2.4 7.6H8c0-3.7.6-6.2 2.4-7.6-1.6-.8-3.2-2.2-3.2-4.6 0-3.8 4.3-5.4 7.6-5.4V5.4h-2V3.2h2z", details: "M9.6 19.4h12.8M10.2 12.8h11.6", shine: "M10.4 11.2c-.7 1.2-.9 2.4-.5 3.6M10.8 21c-.5 1.3-.7 2.5-.7 3.4", shade: "M21.6 11.2c.7 1.2.9 2.4.5 3.6M21.2 21c.5 1.3.7 2.5.7 3.4" },
  N: { body: KNIGHT_PATH, details: "M16 14L20.5 12M12.6 19.8L18 18 24.4 20M11 25h13M13 22.4h11", shine: "M13 8.2C12.4 10.6 11.2 12.6 9.4 14.6M11.6 17.4c.8-1 1.6-1.8 2.6-2.4", shade: "M19.6 8.4C22.6 10.2 23.8 16 22.4 22.2", extra: "eye" },
};

/** Full outline of each piece (base included), for miniatures: they draw the same silhouettes as the board, so the two never diverge. */
export const PIECE_OUTLINES: Record<string, string> = Object.fromEntries(
  Object.entries(CYBER_SHAPES).map(([kind, shape]) => [kind, kind === "N" ? shape.body : `${shape.body}${CYBER_BASE}`]),
);

const CYBER_PALETTE = {
  w: { fill: "#93aec5", rim: "#e9f3fa", shine: "#dfe7ee", shade: "#849db1", detail: "#eff3f6" },

  b: { fill: "#1a212b", rim: "#8fb4d6", shine: "#7d93ab", shade: "#05070a", detail: "#8fb4d6" },
} as const;

/** Knight's strokes and colours, reused by Galahad's cyber avatar. */
export const BOARD_KNIGHT = { shape: CYBER_SHAPES.N, colors: CYBER_PALETTE };

const CYBER_VIEW = "0 0 32 32";
/** Top of each piece's outline (the base is common, at 29.5): used to put them at the same height, centred in the square. */
const CYBER_TOP: Record<string, number> = { P: 2.8, R: 5, B: 2.4, Q: 1.2, K: 1.6, N: 3.8 };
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
  const outline = kind === "N" ? shape.body : `${shape.body}${CYBER_BASE}`;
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
      {shape.extra === "crown" && [[6.4, 4.6], [12.4, 2.3], [19.6, 2.3], [25.6, 4.6]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="1.1" style={{ fill: accent, stroke: outlineColor }} strokeWidth="0.5" />)}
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
