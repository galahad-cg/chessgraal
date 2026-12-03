/** Piece values and names shared by the tactical detectors (the king is worth 100: never « tradable »). */
export const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export const PIECE_NAMES: Record<string, string> = {
  p: "pion",
  n: "cavalier",
  b: "fou",
  r: "tour",
  q: "dame",
  k: "roi",
};

export function pieceValue(type: string): number {
  return PIECE_VALUES[type] ?? 0;
}
