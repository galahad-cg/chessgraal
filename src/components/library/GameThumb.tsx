import { memo, useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";

type Dot = { x: number; y: number; color: "w" | "b"; r: number };

/** Radius of a piece's disc, out of a 1-unit square: the pieces read by weight, not by silhouette, at this size. */
const RADIUS: Record<string, number> = { p: 0.24, n: 0.33, b: 0.33, r: 0.33, q: 0.4, k: 0.4 };

/** The dark squares as a single path (the light ones are the background): 32 rectangles for the price of one element. */
const DARK_SQUARES = Array.from({ length: 64 }, (_, i) => [i % 8, Math.floor(i / 8)])
  .filter(([x, y]) => (x + y) % 2 === 1)
  .map(([x, y]) => `M${x} ${y}h1v1h-1z`)
  .join("");

/** Final positions already computed: replaying a game is cheap, but a list of hundreds scrolls past them again and again. */
const cache = new Map<string, Dot[]>();

function finalDots(id: string, pgn: string): Dot[] {
  const cached = cache.get(id);
  if (cached) return cached;
  let dots: Dot[] = [];
  try {
    const chess = new Chess();
    chess.loadPgn(pgn, { strict: false });
    chess.board().forEach((rank, y) => rank.forEach((piece, x) => {
      if (piece) dots.push({ x, y, color: piece.color, r: RADIUS[piece.type] });
    }));
  } catch {
    dots = [];
  }
  cache.set(id, dots);
  return dots;
}

/**
 * Thumbnail of a game's final position, seen from the followed player's side.
 * The position is only computed once the row is near the screen, so a long list opens as fast as a short one.
 */
export const GameThumb = memo(function GameThumb({ id, pgn, flipped }: { id: string; pgn: string; flipped: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const [dots, setDots] = useState<Dot[] | null>(() => cache.get(id) ?? null);

  useEffect(() => {
    if (dots) return;
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setDots(finalDots(id, pgn));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      setDots(finalDots(id, pgn));
    }, { rootMargin: "240px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [dots, id, pgn]);

  return (
    <svg ref={ref} className="library-thumb" viewBox="0 0 8 8" aria-hidden="true" focusable="false">
      <rect width="8" height="8" className="library-thumb-light" />
      <path d={DARK_SQUARES} className="library-thumb-dark" />
      <g transform={flipped ? "rotate(180 4 4)" : undefined}>
        {dots?.map((dot) => (
          <circle key={`${dot.x}${dot.y}`} cx={dot.x + 0.5} cy={dot.y + 0.5} r={dot.r} className={dot.color === "w" ? "library-thumb-w" : "library-thumb-b"} />
        ))}
      </g>
    </svg>
  );
});
