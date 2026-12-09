import { Chess } from "chess.js";
import { tr } from "../i18n";

/** “Eraser” tool of the palette: a click on a square removes its piece. */
export const ERASE_TOOL = "erase";

/** Palette pieces: key of the board's piece set (“wK”), FEN letter and label. */
export const PALETTE = (["w", "b"] as const).flatMap((color) =>
  (["K", "Q", "R", "B", "N", "P"] as const).map((type) => ({
    key: `${color}${type}`,
    letter: color === "w" ? type : type.toLowerCase(),
    /** Label in the active language, read on every access. */
    get label() { return tr("position.paletteLabel", { color: tr(color === "w" ? "position.colorW" : "position.colorB"), piece: tr(`piece.${type}`) }); },
  })),
);

export const CASTLING_RIGHTS = [
  { right: "K" },
  { right: "Q" },
  { right: "k" },
  { right: "q" },
] as const;

/** Returns the normalised FEN, or an error message if the position is invalid. */
export function parseFen(text: string): { fen: string } | { error: string } {
  const fen = text.trim().replace(/\s+/g, " ");
  if (!fen) return { error: tr("position.fenEmpty") };
  try {
    // An abbreviated FEN (piece placement only) is completed: White to move, no castling or en passant.
    const full = fen.split(" ").length === 1 ? `${fen} w - - 0 1` : fen;
    const game = new Chess(full);
    const normalised = game.fen();
    // The side that just moved cannot be in check (an illegal position that crashes Stockfish): look at the board with the other side to move.
    const fields = normalised.split(" ");
    fields[1] = game.turn() === "w" ? "b" : "w";
    fields[3] = "-";
    if (new Chess(fields.join(" ")).isCheck()) return { error: tr(game.turn() === "w" ? "position.fenCheckW" : "position.fenCheckB") };
    return { fen: normalised };
  } catch {
    return { error: tr(invalidCause(placementOf(fen))) };
  }
}

/** Key of the message naming why a position is rejected (the generic one when the cause is not one of the usual ones). */
function invalidCause(placement: string): Parameters<typeof tr>[0] {
  const count = (letter: string) => placement.split(letter).length - 1;
  for (const [letter, suffix] of [["K", "W"], ["k", "B"]] as const) {
    if (count(letter) === 0) return `position.fenNoKing${suffix}` as const;
    if (count(letter) > 1) return `position.fenManyKings${suffix}` as const;
  }
  const rows = placement.split("/");
  if (/p/i.test(rows[0] ?? "") || /p/i.test(rows[7] ?? "")) return "position.fenPawnEdge";
  return "position.fenInvalid";
}

/** Piece placement field of a FEN (the abbreviated form has only that). */
const placementOf = (fen: string) => fen.split(" ")[0] ?? "";

/** Place of each piece on the ring (degrees, 0 = right, clockwise): kings at the poles (black at the top, white at the bottom), then five rows where the white piece (left) faces the same black piece (right). */
const RING_ANGLES: Record<string, number> = { bK: -90, wK: 90 };
["Q", "R", "B", "N", "P"].forEach((type, row) => {
  RING_ANGLES[`b${type}`] = -60 + row * 30;
  RING_ANGLES[`w${type}`] = 240 - row * 30;
});

/** Geometry of the ring: piece size, radius and centre brought back into the window. */
export function ringLayout(center: { x: number; y: number }, size: number) {
  const piece = Math.max(40, Math.min(size, 72));
  const radius = piece * 2.1;
  const margin = radius + piece / 2 + 4;
  const x = Math.min(Math.max(center.x, margin), Math.max(margin, window.innerWidth - margin));
  const y = Math.min(Math.max(center.y, margin), Math.max(margin, window.innerHeight - margin));
  return { piece, radius, x, y };
}

/** Offset (px) of a piece relative to the centre of the ring. */
export function ringOffset(key: string, radius: number) {
  const angle = (RING_ANGLES[key] * Math.PI) / 180;
  return { left: Math.cos(angle) * radius, top: Math.sin(angle) * radius };
}
