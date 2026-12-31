import { useEffect, useMemo, useRef, useState } from "react";
import { defaultArrowOptions, useChessboardContext } from "react-chessboard";
import { arrowLine, arrowShape, growingArrow, squareCenter } from "../../lib/arrowGeometry";
import { playableArrows } from "../../lib/drawnLine";
import { tr } from "../../i18n";

/** The library still records the arrows drawn with a right click, `DrawnArrows` draws them: its own are transparent. */
export const HIDDEN_LIBRARY_ARROWS = { ...defaultArrowOptions, opacity: 0, activeOpacity: 0 };

/** Colour of an arrow drawn without any key. */
const PLAIN = defaultArrowOptions.color;
const WIDTH = 0.17;

/** Moves a line needs before it can be replayed. */
const REPLAY_FROM = 3;
/** On a replay (ms): the board stays empty for a moment, then each arrow takes its time to be drawn, with a pause before the next. */
const REPLAY_EMPTY = 250;
const REPLAY_DRAW = 480;
const REPLAY_STEP = 640;
const easeInOut = (t: number) => t * t * (3 - 2 * t);

type Drawn = { uci: string; color: string };

/** The arrows of one colour are painted as one flat shape: where two share a path, the tint does not darken. */
const byColor = <T extends Drawn>(arrows: T[]): [string, T[]][] => [...new Set(arrows.map(({ color }) => color))].map((color) => [color, arrows.filter((arrow) => arrow.color === color)]);

/** The app's replay circle with one of our arrows in it. */
const ReplayIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M5.2 6.6A9 9 0 1 1 3 12M4.6 2.4v4.8h4.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path transform="translate(2.1 2.5) scale(.8)" d="M8.3 16.6 13.1 10.4 11.2 9 17 7.4 16.6 13.3 14.9 11.8 9.5 17.6Z" fill={PLAIN} stroke={PLAIN} strokeWidth=".7" strokeLinejoin="round" />
  </svg>
);

/**
 * The arrows drawn by the user, on every board. Each has the colour of the key held, if any: the app never picks one.
 * From three moves that can be played one after the other, a button under the board clears them all and draws them again in the order of the user, whatever their colours.
 * An arrow never moves once drawn, whatever is drawn after it: those of one piece share the start of their path, like branches.
 * `canReplay` is false where something else takes the place of the button.
 */
export default function DrawnArrows({ fen, canReplay = true }: { fen: unknown; canReplay?: boolean }) {
  const { internalArrows, newArrowStartSquare, newArrowOverSquare, boardOrientation } = useChessboardContext();
  const over = newArrowOverSquare?.square;
  const drawing = newArrowStartSquare && over && over !== newArrowStartSquare ? `${newArrowStartSquare}${over}` : null;
  const drawingColor = newArrowOverSquare?.color ?? PLAIN;

  const { shapes, isLine } = useMemo(() => {
    const done: Drawn[] = internalArrows.map((arrow) => ({ uci: arrow.startSquare + arrow.endSquare, color: arrow.color })).filter(({ uci }) => uci !== drawing);
    const all = drawing ? [...done, { uci: drawing, color: drawingColor }] : done;
    return {
      shapes: all.map(({ uci, color }) => {
        const line = arrowLine(squareCenter(uci.slice(0, 2), boardOrientation), squareCenter(uci.slice(2, 4), boardOrientation), 0);
        return { uci, line, points: arrowShape(line, WIDTH), color };
      }),
      isLine: done.length >= REPLAY_FROM && playableArrows(typeof fen === "string" ? fen : "", done.map(({ uci }) => uci)) >= REPLAY_FROM,
    };
  }, [internalArrows, drawing, drawingColor, fen, boardOrientation]);

  const board = useRef<SVGSVGElement>(null);
  // A new object on each press, so that a press during the replay starts it again.
  const [run, setRun] = useState<{ shapes: typeof shapes } | null>(null);
  const replaying = run?.shapes === shapes;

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
    const bodies = shapes.map(({ uci }) => board.current?.querySelector(`[data-arrow="${uci}"]`));
    const start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const elapsed = now - start - REPLAY_EMPTY;
      shapes.forEach(({ line }, order) => {
        const progress = Math.min(1, Math.max(0, (elapsed - order * REPLAY_STEP) / REPLAY_DRAW));
        bodies[order]?.setAttribute("points", growingArrow(line, WIDTH, still ? Math.ceil(progress) : easeInOut(progress)));
      });
      if (elapsed < (shapes.length - 1) * REPLAY_STEP + REPLAY_DRAW) frame = requestAnimationFrame(draw);
      else setRun(null);
    };
    draw(start);
    return () => {
      cancelAnimationFrame(frame);
      shapes.forEach(({ points }, order) => bodies[order]?.setAttribute("points", points));
    };
  }, [run, replaying, shapes]);

  if (shapes.length === 0) return null;
  return <>
    <svg ref={board} className={`best-moves-arrows drawn-arrows${replaying ? " is-replaying" : ""}`} viewBox="0 0 8 8" aria-hidden="true">
      {byColor(shapes).map(([color, arrows]) => (
        <g key={color} className="arrow-tint" style={{ fill: color, stroke: color }}>
          {arrows.map(({ uci, points }) => <polygon key={`${uci} ${boardOrientation}`} className="arrow-body" data-arrow={uci} points={points} />)}
        </g>
      ))}
    </svg>
    {canReplay && isLine && (
      <button type="button" className="replay-arrows" title={tr("board.replayArrows")} onClick={() => setRun({ shapes })}>
        <ReplayIcon />
        <span>{tr("board.replayArrows")}</span>
      </button>
    )}
  </>;
}
