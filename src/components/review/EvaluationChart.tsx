import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { DisplayClass, ReviewMove } from "../../lib/types";
import { tr } from "../../i18n";
import { classificationLabel, displayClassification, formatEvaluationShort, frenchSan } from "../../lib/reviewFormat";

/** Moves marked with a dot of their classification colour: only the game's highlights, not every move. */
const MARKED_CLASSES: readonly DisplayClass[] = ["brilliant", "great", "miss", "mistake", "blunder"];

const WIDTH = 720;
const LEFT = 12;
const PLOT_WIDTH = 696;
const ZERO_Y = 90;
/** Visual clipping at ±8 pawns to keep a readable curve. */
const CLAMP_CP = 800;
const Y_SCALE = 0.075;

const pointY = (score: number) => Math.max(12, Math.min(168, ZERO_Y - Math.max(-CLAMP_CP, Math.min(CLAMP_CP, score)) * Y_SCALE));

type EvaluationChartProps = {
  /** Evaluations from White's point of view, indexed by position (0 = start). */
  scores: number[];
  index: number;
  /** Moves of the game: those that matter (mistakes, blunders…) are coloured on the curve. */
  moves?: ReviewMove[];
  onSelect: (ply: number) => void;
  /** Dragging on the curve only aims at a move (cursor, label, preview): on release, `onAim` is called and the aim stays displayed; only a press on the preview calls `onSelect`. */
  deferSelect?: boolean;
  onAim?: (ply: number) => void;
  /** Preview (for example the position) floating above the curve during a deferred drag. */
  renderPreview?: (ply: number) => ReactNode;
};

/** Maximum horizontal zoom: at least this many half-moves stay visible. */
const MIN_VISIBLE_PLIES = 4;
/** Movement (in screen pixels) beyond which a sliding finger moves the curve instead of aiming at a dot. */
const DRAG_THRESHOLD = 8;
/** Same threshold with the mouse, where the gesture is more precise: beyond it, a held click scrolls through the moves. */
const MOUSE_DRAG_THRESHOLD = 4;

type View = { zoom: number; start: number };
const FULL_VIEW: View = { zoom: 1, start: 0 };

export default function EvaluationChart({ scores, index, moves, onSelect, deferSelect = false, onAim, renderPreview }: EvaluationChartProps) {
  /** Move aimed at by a deferred drag: stays displayed on release, until the displayed move changes elsewhere. */
  const [preview, setPreview] = useState<number | null>(null);
  /** The finger is still down: the preview does not capture presses. */
  const [aiming, setAiming] = useState(false);
  const cursorPly = preview ?? index;
  // Position (0 = start) → marked classification: the move of rank `ply` leads to position `ply`.
  const marks = new Map<number, DisplayClass>();
  moves?.forEach((move) => {
    const shown = displayClassification(move);
    if (MARKED_CLASSES.includes(shown)) marks.set(move.ply, shown);
  });

  // Zoom: `zoom` times closer, `start` = half-move at the left edge of the visible window.
  const last = Math.max(1, scores.length - 1);
  const maxZoom = Math.max(1, last / MIN_VISIBLE_PLIES);
  const [view, setView] = useState<View>(FULL_VIEW);
  const clampView = (zoom: number, start: number): View => {
    const z = Math.max(1, Math.min(maxZoom, zoom));
    return z <= 1.001 ? FULL_VIEW : { zoom: z, start: Math.max(0, Math.min(last - last / z, start)) };
  };
  const shownView = clampView(view.zoom, view.start);
  const span = last / shownView.zoom;
  const pxPerPly = PLOT_WIDTH / span;
  const pointX = (ply: number) => (scores.length > 1 ? LEFT + (ply - shownView.start) * pxPerPly : WIDTH / 2);

  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, { x: number }>());
  /** Start of the current gesture (pinch or drag): original view, gap/centre of the fingers. */
  const gesture = useRef<{ view: View; dist: number; mid: number; clientX: number; moved: boolean } | null>(null);
  const ignoreClickUntil = useRef(0);
  /** Last half-move reached by dragging the finger/mouse over the unzoomed curve (avoids repeating the selection). */
  const scrubbedPly = useRef<number | null>(null);
  /** X coordinate in the curve's plane (viewBox units) of a screen x coordinate. */
  const toSvgX = (clientX: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? ((clientX - rect.left) * WIDTH) / rect.width : 0;
  };
  /** Zoom `zoom` while keeping the half-move `anchorPly` under `anchorX` (curve plane). */
  const zoomAround = (zoom: number, anchorPly: number, anchorX: number) => {
    const z = Math.max(1, Math.min(maxZoom, zoom));
    const nextPxPerPly = (PLOT_WIDTH * z) / last;
    setView(clampView(z, anchorPly - (anchorX - LEFT) / nextPxPerPly));
  };
  const beginGesture = () => {
    const touching = [...pointers.current.values()];
    if (touching.length >= 2) {
      const [a, b] = touching;
      gesture.current = { view: shownView, dist: Math.max(1, Math.abs(a.x - b.x)), mid: toSvgX((a.x + b.x) / 2), clientX: (a.x + b.x) / 2, moved: true };
    } else if (touching.length === 1) {
      gesture.current = { view: shownView, dist: 0, mid: toSvgX(touching[0].x), clientX: touching[0].x, moved: false };
    } else gesture.current = null;
  };
  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    pointers.current.set(event.pointerId, { x: event.clientX });
    beginGesture();
    scrubbedPly.current = null;
    // Mouse: the gesture is kept even if the pointer leaves the curve while dragging.
    if (event.pointerType !== "touch" && event.button === 0) { try { svgRef.current?.setPointerCapture(event.pointerId); } catch { /* without capture, the gesture stops on exit */ } }
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const known = pointers.current.get(event.pointerId);
    const start = gesture.current;
    if (!known || !start) return;
    known.x = event.clientX;
    const touching = [...pointers.current.values()];
    const startPxPerPly = (PLOT_WIDTH * start.view.zoom) / last;
    if (touching.length >= 2) {
      const [a, b] = touching;
      ignoreClickUntil.current = performance.now() + 400;
      const anchorPly = start.view.start + (start.mid - LEFT) / startPxPerPly;
      const mid = toSvgX((a.x + b.x) / 2);
      const zoom = start.view.zoom * (Math.max(1, Math.abs(a.x - b.x)) / start.dist);
      const z = Math.max(1, Math.min(maxZoom, zoom));
      setView(clampView(z, anchorPly - (mid - LEFT) / ((PLOT_WIDTH * z) / last)));
    } else if (start.view.zoom > 1) {
      // One finger: the zoomed curve is dragged (below the threshold, it is a simple press on a dot).
      if (!start.moved && Math.abs(event.clientX - start.clientX) < DRAG_THRESHOLD) return;
      start.moved = true;
      setDragging(true);
      ignoreClickUntil.current = performance.now() + 400;
      setView(clampView(start.view.zoom, start.view.start - (toSvgX(event.clientX) - start.mid) / startPxPerPly));
    } else {
      // Whole curve: dragging scrolls through the moves, the cursor follows the finger (below the threshold, it is a simple press).
      if (!start.moved && Math.abs(event.clientX - start.clientX) < (event.pointerType === "touch" ? DRAG_THRESHOLD : MOUSE_DRAG_THRESHOLD)) return;
      start.moved = true;
      ignoreClickUntil.current = performance.now() + 400;
      const ply = plyAt(event.clientX);
      if (ply !== null && ply !== scrubbedPly.current) {
        scrubbedPly.current = ply;
        if (deferSelect) { setPreview(ply); setAiming(true); } else onSelect(ply);
      }
    }
  };
  const onPointerEnd = (event: PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    setDragging(false);
    if (deferSelect && scrubbedPly.current !== null) {
      setAiming(false);
      if (event.type === "pointerup") onAim?.(scrubbedPly.current); else setPreview(null);
      scrubbedPly.current = null;
    }
    if (gesture.current?.moved) ignoreClickUntil.current = performance.now() + 400;
    beginGesture();
  };
  // Ctrl + wheel (or touchpad pinch): same zoom with the mouse. Native listener: React makes `wheel` passive.
  const zoomRef = useRef({ zoomAround, shownView });
  zoomRef.current = { zoomAround, shownView };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      const { zoomAround: around, shownView: current } = zoomRef.current;
      if (!event.ctrlKey) {
        // Zoomed, the wheel scrolls the curve; unzoomed, it lets the page scroll.
        if (current.zoom <= 1) return;
        event.preventDefault();
        const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        setView(clampView(current.zoom, current.start + delta / ((PLOT_WIDTH * current.zoom) / last) * (720 / (svg.getBoundingClientRect().width || 720))));
        return;
      }
      event.preventDefault();
      const x = toSvgX(event.clientX);
      const anchorPly = current.start + (x - LEFT) / ((PLOT_WIDTH * current.zoom) / last);
      around(current.zoom * Math.exp(-event.deltaY * 0.01), anchorPly, x);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [last]);
  // The pinned preview closes on a press outside it and outside the curve (the curve itself re-aims), or on Escape.
  const pinned = preview !== null && !aiming;
  useEffect(() => {
    if (!pinned) return;
    const onDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest(".chart-scrub-preview") || (target && svgRef.current?.contains(target))) return;
      setPreview(null);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setPreview(null); };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown, true); document.removeEventListener("keydown", onKey); };
  }, [pinned]);
  // The displayed move changes elsewhere (arrows, direct press on the curve): the pinned aim no longer has a reason to be.
  useEffect(() => { setPreview((current) => (current !== null && current !== index ? null : current)); }, [index]);
  // The cursor (displayed move) stays in the zoomed window when the move changes elsewhere (arrows, keyboard).
  useEffect(() => {
    setView((current) => {
      if (current.zoom <= 1) return current;
      const visible = last / current.zoom;
      if (index >= current.start && index <= current.start + visible) return current;
      return clampView(current.zoom, index - visible / 2);
    });
  }, [index]);
  const zoomed = shownView.zoom > 1;
  // Zoomed, the dots grow with it (up to ×3.5) to stay easy to aim at.
  const dotScale = Math.min(3.5, 1 + (shownView.zoom - 1) * 0.6);
  /** A press anywhere on the curve goes to the nearest half-move (a target much wider than a dot). */
  const plyAt = (clientX: number) => {
    if (scores.length < 2) return null;
    const ply = Math.round(shownView.start + (toSvgX(clientX) - LEFT) / pxPerPly);
    return Math.max(0, Math.min(scores.length - 1, ply));
  };
  const selectNearest = (clientX: number) => {
    if (performance.now() < ignoreClickUntil.current) return;
    const ply = plyAt(clientX);
    if (ply !== null) onSelect(ply);
  };
  const firstVisible = Math.max(0, Math.floor(shownView.start) - 1);
  const lastVisible = Math.min(scores.length - 1, Math.ceil(shownView.start + span) + 1);
  // Two charts may coexist: unique clip identifiers.
  const uid = useId().replace(/:/g, "");
  const linePoints = scores.map((score, ply) => `${pointX(ply)},${pointY(score)}`).join(" ");
  const areaPoints = `${pointX(0)},${ZERO_Y} ${linePoints} ${pointX(scores.length - 1)},${ZERO_Y}`;

  return (
    <div className="highlight-chart-wrap">
      {preview !== null && renderPreview && (
        <button type="button" className="chart-scrub-preview" disabled={aiming} onClick={() => onSelect(preview)}>
          {renderPreview(preview)}
          <span>{tr("rv.openThisMove")}</span>
        </button>
      )}
      <svg
        ref={svgRef}
        className="highlight-chart"
        viewBox={`0 0 ${WIDTH} 180`}
        role="img"
        aria-label={tr("rv.chartAria")}
        // The finger belongs to the curve (drag to aim at a move, pinch to zoom): without that, the slightest vertical drift hands control back to the page and cancels the gesture.
        style={{ touchAction: "none", cursor: zoomed ? (dragging ? "grabbing" : "grab") : "pointer", userSelect: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={onPointerEnd}
        onClick={(event) => selectNearest(event.clientX)}
      >
        <defs>
          <clipPath id={`${uid}-w`}><rect x="0" y="0" width={WIDTH} height={ZERO_Y} /></clipPath>
          <clipPath id={`${uid}-b`}><rect x="0" y={ZERO_Y} width={WIDTH} height={180 - ZERO_Y} /></clipPath>
          <clipPath id={`${uid}-plot`}><rect x="0" y="-12" width={WIDTH} height="204" /></clipPath>
        </defs>
        <g clipPath={zoomed ? `url(#${uid}-plot)` : undefined}>
        <line x1={LEFT} y1={ZERO_Y} x2={LEFT + PLOT_WIDTH} y2={ZERO_Y} className="chart-zero-line" />
        <line x1={LEFT} y1="28" x2={LEFT + PLOT_WIDTH} y2="28" className="chart-grid-line" />
        <line x1={LEFT} y1="152" x2={LEFT + PLOT_WIDTH} y2="152" className="chart-grid-line" />
        {scores.length > 1 && (
          <>
            <polygon className="chart-area-white" points={areaPoints} clipPath={`url(#${uid}-w)`} />
            <polygon className="chart-area-black" points={areaPoints} clipPath={`url(#${uid}-b)`} />
            <line x1={pointX(cursorPly)} y1="8" x2={pointX(cursorPly)} y2="172" className="chart-cursor-line" />
            <polyline className="chart-evaluation-line" points={linePoints} />
          </>
        )}
        {scores.map((score, ply) => {
          if (ply < firstVisible || ply > lastVisible) return null;
          const mark = marks.get(ply);
          return (
          <circle
            key={ply}
            cx={pointX(ply)}
            cy={pointY(score)}
            r={(ply === cursorPly ? 5 : mark ? 4.2 : 2.2) * dotScale}
            className={ply === cursorPly ? "chart-point active" : "chart-point"}
            style={{ ...(mark ? { fill: `var(--cls-${mark})`, filter: `drop-shadow(0 0 5px var(--cls-${mark}))` } : {}), ...(dragging ? { cursor: "grabbing" } : {}) }}
            role="button"
            tabIndex={0}
            aria-label={`${tr("rv.chartGoTo", { ply })}${mark ? ` (${classificationLabel(mark)})` : ""}`}
            onClick={(event) => { event.stopPropagation(); if (performance.now() >= ignoreClickUntil.current) onSelect(ply); }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") onSelect(ply);
            }}
          />
          );
        })}
        </g>
        {preview !== null && (() => {
          const aimed = preview > 0 ? moves?.[preview - 1] : undefined;
          const shown = aimed ? displayClassification(aimed) : null;
          return (
            <text x={Math.max(170, Math.min(WIDTH - 170, pointX(preview)))} y="20" textAnchor="middle" className="chart-scrub-label">
              {aimed ? `${aimed.moveNumber}${aimed.color === "b" ? "…" : "."} ${frenchSan(aimed.san)}` : tr("rv.chartStart")}
              {shown && <tspan fill={`var(--cls-${shown})`}>{` · ${classificationLabel(shown)}`}</tspan>}
              {` · ${formatEvaluationShort(scores[preview])}`}
            </text>
          );
        })()}
      </svg>
      {zoomed ? (
        <div className="chart-zoom-bar">
          <span>{tr("rv.chartZoom", { value: shownView.zoom.toFixed(1).replace(/\.0$/, "") })}</span>
          <button type="button" className="chart-zoom-reset" onClick={() => setView(FULL_VIEW)}>{tr("rv.chartReset")}</button>
        </div>
      ) : (
        <div className="chart-axis-labels"><span>{tr("rv.chartStart")}</span><span>{tr("rv.chartMiddle")}</span><span>{tr("rv.chartEnd")}</span></div>
      )}
    </div>
  );
}
