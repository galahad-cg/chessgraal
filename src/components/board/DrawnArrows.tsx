import { useEffect, useId, useMemo, useRef, useState } from "react";
import { defaultArrowOptions, useChessboardContext } from "react-chessboard";
import { arrowLine, arrowShape, arrowTrack, squareCenter, toPoints } from "../../lib/arrowGeometry";
import { drawnLineSides } from "../../lib/drawnLine";
import { tr } from "../../i18n";

/** The library still records the arrows drawn with a right click, `DrawnArrows` draws them: its own are transparent. */
export const HIDDEN_LIBRARY_ARROWS = { ...defaultArrowOptions, opacity: 0, activeOpacity: 0 };

/** Colour of an arrow drawn without any key: White's in a line, Black's has its own in each theme. */
const PLAIN = defaultArrowOptions.color;
const BLACK_IN_LINE = "var(--arrow-line-b)";
const WIDTH = 0.17;

/** Moves a line needs before it can be replayed: with two, the colours already say which one comes first. */
const REPLAY_FROM = 3;
/** Time an arrow takes to be drawn again, and from one arrow to the next (ms). */
const REPLAY_DRAW = 340;
const REPLAY_STEP = 460;

type Drawn = { uci: string; color: string };

/** The arrows of one colour are painted as one flat shape: where two share a path, the tint does not darken. */
const byColor = <T extends Drawn>(arrows: T[]): [string, T[]][] => [...new Set(arrows.map(({ color }) => color))].map((color) => [color, arrows.filter((arrow) => arrow.color === color)]);

/** The app's replay circle with one of our arrows in it. */
const ReplayIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
    <path d="M5.2 6.6A9 9 0 1 1 3 12M4.6 2.4v4.8h4.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path transform="translate(2.1 2.5) scale(.8)" d="M8.3 16.6 13.1 10.4 11.2 9 17 7.4 16.6 13.3 14.9 11.8 9.5 17.6Z" fill={PLAIN} stroke={PLAIN} strokeWidth=".7" strokeLinejoin="round" />
  </svg>
);

/**
 * The arrows drawn by the user, on every board. Moves drawn one after the other as a playable line take one colour per side,
 * and from three moves on a button under the board draws the line again from its first one, to find its order back;
 * an arrow drawn with a key keeps the colour of that key and stays out of the line.
 * An arrow never moves once drawn, whatever is drawn after it: those of one piece share the start of their path, like branches.
 * `canReplay` is false where something else takes the place of the button.
 */
export default function DrawnArrows({ fen, canReplay = true }: { fen: unknown; canReplay?: boolean }) {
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
    return all.map(({ uci, color }) => {
      const line = arrowLine(squareCenter(uci.slice(0, 2), boardOrientation), squareCenter(uci.slice(2, 4), boardOrientation), 0);
      return { uci, points: arrowShape(line, WIDTH), track: arrowTrack(line, WIDTH), order: color === PLAIN && plain.indexOf(uci) < sides.length ? plain.indexOf(uci) : -1, color: color === PLAIN && sides[plain.indexOf(uci)] === "b" ? BLACK_IN_LINE : color };
    });
  }, [internalArrows, drawing, drawingColor, fen, boardOrientation]);

  const line = useMemo(() => {
    const moves = shapes.filter(({ uci, order }) => order >= 0 && uci !== drawing).sort((a, b) => a.order - b.order);
    return canReplay && moves.length >= REPLAY_FROM ? moves : [];
  }, [shapes, drawing, canReplay]);
  const id = useId();
  const board = useRef<SVGSVGElement>(null);
  // A new object on each press, so that a press during the replay starts it again.
  const [run, setRun] = useState<{ line: typeof line } | null>(null);
  const replaying = run?.line === line;

  // A press on the squares goes back to the arrows at once.
  useEffect(() => {
    const host = board.current?.parentElement;
    if (!host || !replaying) return;
    const stop = (event: PointerEvent) => { if (!(event.target as Element).closest(".replay-arrows")) setRun(null); };
    host.addEventListener("pointerdown", stop);
    return () => host.removeEventListener("pointerdown", stop);
  }, [replaying]);

  useEffect(() => {
    if (!replaying || !board.current) return;
    // Less motion: each arrow appears at once, in its turn.
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const running = [...board.current.querySelectorAll<SVGPolylineElement>("mask polyline")].map((track) =>
      track.animate?.([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: still ? 1 : REPLAY_DRAW, delay: Number(track.dataset.order) * REPLAY_STEP, fill: "both", easing: "ease-out" }));
    const end = window.setTimeout(() => setRun(null), line.length * REPLAY_STEP);
    return () => { window.clearTimeout(end); running.forEach((animation) => animation?.cancel()); };
  }, [run, replaying, line]);

  if (shapes.length === 0) return null;
  return <>
    <svg ref={board} className={`best-moves-arrows drawn-arrows${replaying ? " is-replaying" : ""}`} viewBox="0 0 8 8" aria-hidden="true">
      {byColor(shapes).map(([color, arrows]) => (
        <g key={color} className="arrow-tint" style={{ fill: color, stroke: color }}>
          {arrows.map(({ uci, points }) => <polygon key={uci} className="arrow-body" data-arrow={uci} points={points} />)}
        </g>
      ))}
      {replaying && byColor(line).map(([color, arrows]) => (
        <g key={`replay ${color}`} className="arrow-tint is-replayed" style={{ fill: color, stroke: color }}>
          {arrows.map(({ uci, points, track, order }) => (
            <g key={uci}>
              <mask id={`${id}${uci}`} maskUnits="userSpaceOnUse" x="0" y="0" width="8" height="8">
                <polyline data-order={order} points={toPoints(track)} pathLength={1} strokeDasharray="1 1.1" fill="none" stroke="#fff" strokeWidth={WIDTH * 3.8} />
              </mask>
              <polygon className="arrow-body" mask={`url(#${id}${uci})`} points={points} />
            </g>
          ))}
        </g>
      ))}
    </svg>
    {line.length > 0 && (
      <button type="button" className="replay-arrows" aria-label={tr("board.replayArrows")} title={tr("board.replayArrows")} onClick={() => setRun({ line })}>
        <ReplayIcon />
      </button>
    )}
  </>;
}
