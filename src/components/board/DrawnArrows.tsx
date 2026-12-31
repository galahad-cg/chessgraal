import { useEffect, useId, useMemo, useRef, useState } from "react";
import { defaultArrowOptions, useChessboardContext } from "react-chessboard";
import { arrowLine, arrowShape, arrowStop, arrowTrack, avoidOverlaps, isNearTrack, spreadOffsets, squareCenter, toPoints } from "../../lib/arrowGeometry";
import { drawnLineSides } from "../../lib/drawnLine";

/** The library still records the arrows drawn with a right click, `DrawnArrows` draws them: its own are transparent. */
export const HIDDEN_LIBRARY_ARROWS = { ...defaultArrowOptions, opacity: 0, activeOpacity: 0 };

/** Colour of an arrow drawn without any key: White's in a line, Black's has its own in each theme. */
const PLAIN = defaultArrowOptions.color;
const BLACK_IN_LINE = "var(--arrow-line-b)";
const WIDTH = 0.17;
/** Heads of two drawn arrows side by side need more room than the app's, which are apart by `ARROW_SPREAD`. */
const LANE = 1.35;

/** Moves a line needs before it can be replayed: with two, the colours already say which one comes first. */
const REPLAY_FROM = 3;
/** Rest of the mouse on an arrow that starts the replay (ms): crossing the board to draw the next arrow does not. */
const HOVER_REST = 220;
/** Time an arrow takes to be drawn again, and from one arrow to the next (ms). */
const REPLAY_DRAW = 340;
const REPLAY_STEP = 460;
/** How close to the middle of an arrow the mouse counts as on it, in squares. */
const HOVER_REACH = 0.2;

type Drawn = { uci: string; color: string };

function layout(ucis: string[]) {
  const spread = spreadOffsets(ucis.map((uci, rank) => ({ uci, rank })));
  const avoid = avoidOverlaps(ucis, spread);
  return (uci: string) => ({
    offset: (spread.get(uci) ?? avoid.offsets.get(uci) ?? 0) * LANE,
    bend: avoid.bend.has(uci),
    stop: arrowStop(uci, ucis),
  });
}

/**
 * The arrows drawn by the user, on every board. Moves drawn one after the other as a playable line take one colour per side,
 * and resting the mouse on one of them draws the line again from its first move, to find its order back;
 * an arrow drawn with a key keeps the colour of that key and stays out of the line.
 */
export default function DrawnArrows({ fen }: { fen: unknown }) {
  const { internalArrows, newArrowStartSquare, newArrowOverSquare, boardOrientation } = useChessboardContext();
  const over = newArrowOverSquare?.square;
  const drawing = newArrowStartSquare && over && over !== newArrowStartSquare ? `${newArrowStartSquare}${over}` : null;
  const drawingColor = newArrowOverSquare?.color ?? PLAIN;

  const shapes = useMemo(() => {
    const done: Drawn[] = internalArrows.map((arrow) => ({ uci: arrow.startSquare + arrow.endSquare, color: arrow.color })).filter(({ uci }) => uci !== drawing);
    const all = drawing ? [...done, { uci: drawing, color: drawingColor }] : done;
    if (all.length === 0) return [];
    const plain = all.filter(({ color }) => color === PLAIN).map(({ uci }) => uci);
    const sides = typeof fen === "string" ? drawnLineSides(fen, plain) : [];
    // The arrow being drawn makes room for itself; those already there do not move until it is dropped.
    const settled = layout(done.map(({ uci }) => uci));
    const joining = layout(all.map(({ uci }) => uci));
    return all.map(({ uci, color }) => {
      const { offset, bend, stop } = uci === drawing ? joining(uci) : settled(uci);
      const line = arrowLine(squareCenter(uci.slice(0, 2), boardOrientation), squareCenter(uci.slice(2, 4), boardOrientation), offset, bend, stop);
      return { uci, points: arrowShape(line, WIDTH), track: arrowTrack(line, WIDTH), order: color === PLAIN && plain.indexOf(uci) < sides.length ? plain.indexOf(uci) : -1, color: color === PLAIN && sides[plain.indexOf(uci)] === "b" ? BLACK_IN_LINE : color };
    });
  }, [internalArrows, drawing, drawingColor, fen, boardOrientation]);

  const line = useMemo(() => {
    const moves = drawing ? [] : shapes.filter(({ order }) => order >= 0).sort((a, b) => a.order - b.order);
    return moves.length >= REPLAY_FROM ? moves : [];
  }, [shapes, drawing]);
  const id = useId();
  const board = useRef<SVGSVGElement>(null);
  const [replayed, setReplayed] = useState<typeof line | null>(null);
  const replaying = replayed === line && line.length > 0;

  // The arrows let every click through to the squares, so the mouse is read from the board around them.
  useEffect(() => {
    const svg = board.current;
    const host = svg?.parentElement;
    if (!svg || !host || line.length === 0) return;
    let timer = 0;
    // The mouse is still on the arrow it has just drawn: it has to leave it first.
    let on = true;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = svg.getBoundingClientRect();
      const point = { x: ((event.clientX - box.left) / box.width) * 8, y: ((event.clientY - box.top) / box.height) * 8 };
      const near = event.buttons === 0 && line.some(({ track }) => isNearTrack(point, track, HOVER_REACH));
      if (near === on) return;
      on = near;
      window.clearTimeout(timer);
      if (near) timer = window.setTimeout(() => setReplayed(line), HOVER_REST);
    };
    const stop = () => { window.clearTimeout(timer); setReplayed(null); };
    const leave = () => { on = false; window.clearTimeout(timer); };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerdown", stop);
    host.addEventListener("pointerleave", leave);
    return () => {
      window.clearTimeout(timer);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerdown", stop);
      host.removeEventListener("pointerleave", leave);
    };
  }, [line]);

  useEffect(() => {
    if (!replaying || !board.current) return;
    // Less motion: each arrow appears at once, in its turn.
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const running = [...board.current.querySelectorAll("mask polyline")].map((track, i) =>
      track.animate?.([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: still ? 1 : REPLAY_DRAW, delay: i * REPLAY_STEP, fill: "both", easing: "ease-out" }));
    const end = window.setTimeout(() => setReplayed(null), line.length * REPLAY_STEP);
    return () => { window.clearTimeout(end); running.forEach((animation) => animation?.cancel()); };
  }, [replaying, line]);

  if (shapes.length === 0) return null;
  return (
    <svg ref={board} className={`best-moves-arrows drawn-arrows${replaying ? " is-replaying" : ""}`} viewBox="0 0 8 8" aria-hidden="true">
      {shapes.map(({ uci, points, color }) => <polygon key={uci} className={`arrow-body${uci === drawing ? " is-drawing" : ""}`} data-arrow={uci} style={{ fill: color, stroke: color }} points={points} />)}
      {replaying && line.map(({ uci, points, track, color }) => (
        <g key={uci}>
          <mask id={`${id}${uci}`} maskUnits="userSpaceOnUse" x="0" y="0" width="8" height="8">
            <polyline points={toPoints(track)} pathLength={1} strokeDasharray="1 1.1" fill="none" stroke="#fff" strokeWidth={WIDTH * 3.8} />
          </mask>
          <polygon className="arrow-body is-replayed" mask={`url(#${id}${uci})`} style={{ fill: color, stroke: color }} points={points} />
        </g>
      ))}
    </svg>
  );
}
