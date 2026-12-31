import { memo, useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import { PIECE_OUTLINES } from "../../lib/boardPieces";
import "./GameThumb.css";

type Dot = { x: number; y: number; color: "w" | "b"; kind: string };

const KINDS = Object.keys(PIECE_OUTLINES);

/**
 * The twelve piece silhouettes, drawn once for the whole list (a hidden sprite) and reused by every thumbnail with <use>:
 * a row costs one small element per piece, not a drawing. Same outlines and theme colours (--pc-*) as the board's pieces.
 */
export function GameThumbSprite() {
  return (
    <svg className="board-thumb-sprite" width="0" height="0" aria-hidden="true" focusable="false">
      {(["w", "b"] as const).flatMap((color) => KINDS.map((kind) => (
        <symbol key={color + kind} id={`gt-${color}${kind}`} viewBox="0 0 32 32">
          <path d={PIECE_OUTLINES[kind]} className="board-thumb-halo" />
          <path d={PIECE_OUTLINES[kind]} className={`board-thumb-${color}`} />
        </symbol>
      )))}
    </svg>
  );
}

/** The dark squares as a single path (the light ones are the background): 32 rectangles for the price of one element. */
const DARK_SQUARES = Array.from({ length: 64 }, (_, i) => [i % 8, Math.floor(i / 8)])
  .filter(([x, y]) => (x + y) % 2 === 1)
  .map(([x, y]) => `M${x} ${y}h1v1h-1z`)
  .join("");

/** What the board shows: the position a list of moves ends on, or a position given as it is. */
type Shown = { pgn: string; fen?: undefined } | { fen: string; pgn?: undefined };

/** Positions already computed: replaying a game is cheap, but a list of hundreds scrolls past them again and again. */
const cache = new Map<string, Dot[]>();

function positionDots(id: string, { pgn, fen }: Shown): Dot[] {
  const cached = cache.get(id);
  if (cached) return cached;
  let dots: Dot[] = [];
  try {
    const chess = new Chess(fen);
    if (pgn !== undefined) chess.loadPgn(pgn, { strict: false });
    chess.board().forEach((rank, y) => rank.forEach((piece, x) => {
      if (piece) dots.push({ x, y, color: piece.color, kind: piece.type.toUpperCase() });
    }));
  } catch {
    dots = [];
  }
  cache.set(id, dots);
  return dots;
}

/**
 * Size of a piece, in squares. With only a few on the board they are drawn larger than their square: at this scale three small
 * pieces get lost among the squares, and there is room around them.
 */
const pieceSize = (count: number) => count <= 8 ? 1.4 : 0.96;

/** Where a piece starts along one axis: centred on its square, but never cut by the edge of the board. */
const pieceStart = (square: number, size: number) => Math.min(Math.max(square + (1 - size) / 2, 0), 8 - size);

/**
 * Thumbnail of a position: the one a list of moves ends on (a game's last one, the one that names an opening), or `fen` (an endgame, a mistake to replay). Seen from the player's side.
 * The position is only computed once the row is near the screen, so a long list opens as fast as a short one.
 */
export const GameThumb = memo(function GameThumb({ id, pgn, fen, flipped }: { id: string; flipped: boolean } & Shown) {
  const ref = useRef<SVGSVGElement>(null);
  const [dots, setDots] = useState<Dot[] | null>(() => cache.get(id) ?? null);

  useEffect(() => {
    if (dots) return;
    const shown: Shown = fen !== undefined ? { fen } : { pgn };
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setDots(positionDots(id, shown));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      setDots(positionDots(id, shown));
    }, { rootMargin: "240px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [dots, id, pgn, fen]);

  const size = pieceSize(dots?.length ?? 0);
  return (
    <svg ref={ref} className="board-thumb" viewBox="0 0 8 8" aria-hidden="true" focusable="false">
      <rect width="8" height="8" className="board-thumb-light" />
      <path d={DARK_SQUARES} className="board-thumb-dark" />
      {/* Seen from Black's side, the squares are mirrored (the pattern is symmetric), never the pieces, which stay upright. */}
      {dots?.map((dot) => (
        <use key={`${dot.x}${dot.y}`} href={`#gt-${dot.color}${dot.kind}`} x={pieceStart(flipped ? 7 - dot.x : dot.x, size)} y={pieceStart(flipped ? 7 - dot.y : dot.y, size)} width={size} height={size} />
      ))}
    </svg>
  );
});
