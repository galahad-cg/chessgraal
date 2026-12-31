import { squareToCell } from "./boardGeometry";

/** Centre of the square in board units (1 = one square), for SVG layers in viewBox 0 0 8 8. */
export function squareCenter(square: string, orientation: "white" | "black") {
  const { column, row } = squareToCell(square, orientation);
  return { x: column + 0.5, y: row + 0.5 };
}

// Best-move arrows: the thickness decreases with rank (1st = best move).
export const BEST_ARROW_WIDTHS = [0.2, 0.15, 0.11, 0.08, 0.055];
/** Gap between two side-by-side arrows, in squares (a little more than the sum of their half-thicknesses). */
const ARROW_SPREAD = 0.22;
/**
 * Arrows starting from the same square in the same direction (e7→e6 and e7→e5): they would overlap, so they are moved apart on either
 * side of the axis, the best on the reference side. Knight moves (bent path) are not grouped.
 */
export function spreadOffsets(arrows: { uci: string; rank: number }[]): Map<string, number> {
  const groups = new Map<string, { uci: string; rank: number }[]>();
  for (const arrow of arrows) {
    const dx = arrow.uci.charCodeAt(2) - arrow.uci.charCodeAt(0);
    const dy = arrow.uci.charCodeAt(3) - arrow.uci.charCodeAt(1);
    if ((Math.abs(dx) === 1 && Math.abs(dy) === 2) || (Math.abs(dx) === 2 && Math.abs(dy) === 1)) continue;
    const key = `${arrow.uci.slice(0, 2)}:${Math.sign(dx)},${Math.sign(dy)}`;
    groups.set(key, [...(groups.get(key) ?? []), arrow]);
  }
  const offsets = new Map<string, number>();
  for (const [key, group] of groups) {
    const [origin, signs] = key.split(":");
    const [dx, dy] = signs.split(",").map(Number);
    // Opposite arrows from the same square (c5→c3 and c5→c8) would read as one double-headed line: each direction keeps to its own right,
    // i.e. to opposite sides of the axis, the best nearest to it.
    const opposed = groups.has(`${origin}:${-dx},${-dy}`);
    if (!opposed && group.length < 2) continue;
    group.sort((a, b) => a.rank - b.rank).forEach((arrow, index) => offsets.set(arrow.uci, opposed ? ARROW_SPREAD / 3 + index * ARROW_SPREAD : (index - (group.length - 1) / 2) * ARROW_SPREAD));
  }
  return offsets;
}

export type Point = { x: number; y: number };
const isKnightMove = (uci: string) => {
  const dx = Math.abs(uci.charCodeAt(2) - uci.charCodeAt(0));
  const dy = Math.abs(uci.charCodeAt(3) - uci.charCodeAt(1));
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
};
/** Straight legs of a move's arrow, in file/rank units: one for a straight move, two for a knight (long side first, or short side first when `short`). */
function arrowLegs(uci: string, short = false): [Point, Point][] {
  const from = { x: uci.charCodeAt(0), y: uci.charCodeAt(1) };
  const to = { x: uci.charCodeAt(2), y: uci.charCodeAt(3) };
  if (!isKnightMove(uci)) return [[from, to]];
  const horizontalFirst = (Math.abs(to.x - from.x) > Math.abs(to.y - from.y)) !== short;
  const corner = horizontalFirst ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
  return [[from, corner], [corner, to]];
}
/** Two legs on the same line that share more than half a square: drawn one over the other, they would read as one arrow. */
function legsOverlap([a0, a1]: [Point, Point], [b0, b1]: [Point, Point]) {
  const ux = a1.x - a0.x, uy = a1.y - a0.y, vx = b1.x - b0.x, vy = b1.y - b0.y;
  if (Math.abs(ux * vy - uy * vx) > 1e-9 || Math.abs((b0.x - a0.x) * uy - (b0.y - a0.y) * ux) > 1e-9) return false;
  const norm = Math.hypot(ux, uy);
  const along = (p: Point) => ((p.x - a0.x) * ux + (p.y - a0.y) * uy) / norm;
  return Math.min(norm, Math.max(along(b0), along(b1))) - Math.max(0, Math.min(along(b0), along(b1))) > 0.5;
}
const arrowsOverlap = (a: string, b: string, shortA = false) => arrowLegs(a, shortA).some((legA) => arrowLegs(b).some((legB) => legsOverlap(legA, legB)));
/**
 * Arrows of different pieces running along the same line (a queen along the 3rd rank and the last leg of a knight's L):
 * a knight whose L overlaps another arrow takes its other route (short side first) when that one is free; two straight arrows
 * are moved apart on either side of the line. Same-origin arrows are left to `spreadOffsets` (`taken`).
 */
export function avoidOverlaps(ucis: string[], taken: Map<string, number> = new Map()): { bend: Set<string>; offsets: Map<string, number> } {
  const bend = new Set<string>();
  const offsets = new Map<string, number>();
  ucis.forEach((uci, i) => {
    const others = ucis.filter((_, j) => j !== i);
    if (isKnightMove(uci) && others.some((other) => arrowsOverlap(uci, other)) && !others.some((other) => arrowsOverlap(uci, other, true))) bend.add(uci);
  });
  ucis.forEach((a, i) => ucis.slice(i + 1).forEach((b) => {
    if (a === b || isKnightMove(a) || isKnightMove(b) || taken.has(a) || taken.has(b) || offsets.has(a) || offsets.has(b) || a.slice(0, 2) === b.slice(0, 2) || !arrowsOverlap(a, b)) return;
    const [[a0, a1]] = arrowLegs(a);
    const [[b0, b1]] = arrowLegs(b);
    const same = (a1.x - a0.x) * (b1.x - b0.x) + (a1.y - a0.y) * (b1.y - b0.y) > 0;
    // Same direction: opposite sides of the axis; opposite directions: each to its own right, which is already opposite sides.
    offsets.set(a, same ? -ARROW_SPREAD / 2 : ARROW_SPREAD / 2);
    offsets.set(b, ARROW_SPREAD / 2);
  }));
  return { bend, offsets };
}

export const LABEL_RADIUS = 0.23;

/** Where an arrow's tip stops before the centre of its square: the piece standing there stays readable. */
const ARROW_STOP = 0.14;
/** The same when several arrows aim at one square: their heads stand around the piece instead of piling up on it. */
const SHARED_ARROW_STOP = 0.27;
/** Where the arrow `uci` stops, among all those of its board. */
export const arrowStop = (uci: string, ucis: string[]) => ucis.some((other) => other !== uci && other.slice(2, 4) === uci.slice(2, 4)) ? SHARED_ARROW_STOP : ARROW_STOP;

/** The line of an arrow, shifted sideways by `offset`: from the centre of its square to its tip, its bend if a knight's, and the direction of its head. */
export function arrowLine(rawFrom: Point, rawTo: Point, offset: number, bend?: boolean, stop = ARROW_STOP) {
  // Two opposite arrows (c5→d4 and d4→c5) overlap: each is shifted to its right so that both can be seen.
  const norm = Math.hypot(rawTo.x - rawFrom.x, rawTo.y - rawFrom.y) || 1;
  const shiftX = -((rawTo.y - rawFrom.y) / norm) * offset;
  const shiftY = ((rawTo.x - rawFrom.x) / norm) * offset;
  const from = { x: rawFrom.x + shiftX, y: rawFrom.y + shiftY };
  const target = { x: rawTo.x + shiftX, y: rawTo.y + shiftY };
  // Knight: bent path (long side of the L first), the head follows the last segment.
  const dx = Math.abs(rawTo.x - rawFrom.x);
  const dy = Math.abs(rawTo.y - rawFrom.y);
  const knight = (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
  const corner = knight ? ((dx > dy) !== Boolean(bend) ? { x: target.x, y: from.y } : { x: from.x, y: target.y }) : null;
  const last = corner ?? from;
  const full = Math.hypot(target.x - last.x, target.y - last.y);
  const ux = (target.x - last.x) / full;
  const uy = (target.y - last.y) / full;
  return { from, to: { x: target.x - ux * stop, y: target.y - uy * stop }, corner, length: full - stop, ux, uy };
}

// Proportions of an arrow, in thicknesses of its line.
const HEAD_LENGTH = 2.3;
const HEAD_HALF = 1.65;
const HEAD_NOTCH = 0.4;
/** The arrow starts at the edge of the piece it moves, not across it. */
const ARROW_GAP = 0.36;
/** Line kept between the start and the head of a short arrow: it steps back over its piece rather than being a head alone. */
const MIN_SHAFT = 0.2;
const ELBOW_RADIUS = 0.24;
const SHAFT_STEPS = 12;
const between = (p: Point, q: Point, t: number): Point => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });

/** Middle line of an arrow, from its start to the notch of its head, with a rounded elbow for a knight. */
function arrowSpine({ from, to, corner, ux, uy, length }: ReturnType<typeof arrowLine>, width: number): Point[] {
  const head = HEAD_LENGTH * width;
  const neck = { x: to.x - ux * (head - HEAD_NOTCH * width), y: to.y - uy * (head - HEAD_NOTCH * width) };
  const towards = corner ?? to;
  const firstLeg = Math.hypot(towards.x - from.x, towards.y - from.y);
  const gap = corner ? ARROW_GAP : Math.max(0, Math.min(ARROW_GAP, length - head - MIN_SHAFT));
  const start = between(from, towards, gap / firstLeg);
  const path: Point[] = [];
  const run = (point: (t: number) => Point, first = 0) => { for (let i = first; i <= SHAFT_STEPS; i++) path.push(point(i / SHAFT_STEPS)); };
  if (corner) {
    const into = between(corner, from, ELBOW_RADIUS / firstLeg);
    const out = { x: corner.x + ux * ELBOW_RADIUS, y: corner.y + uy * ELBOW_RADIUS };
    run((t) => between(start, into, t));
    run((t) => between(between(into, corner, t), between(corner, out, t), t), 1);
    path.push(neck);
  } else run((t) => between(start, neck, t));
  return path;
}

const toPoints = (points: Point[]) => points.map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`).join(" ");

/** The way a move goes, from the start of its arrow to its tip. */
export const arrowTrack = (line: ReturnType<typeof arrowLine>, width: number): Point[] => [...arrowSpine(line, width), line.to];

/** Outline of a line that widens towards the slightly notched head standing at `to`, `scale` being the size of that head. */
function outline(path: Point[], { to, ux, uy }: { to: Point; ux: number; uy: number }, width: number, scale = 1): string {
  const head = HEAD_LENGTH * width * scale;
  const left: Point[] = [];
  const right: Point[] = [];
  path.forEach((p, i) => {
    const a = path[Math.max(i - 1, 0)];
    const b = path[Math.min(i + 1, path.length - 1)];
    const norm = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const half = (width / 2) * (0.6 + (0.4 * i) / (path.length - 1));
    const nx = (-(b.y - a.y) / norm) * half;
    const ny = ((b.x - a.x) / norm) * half;
    left.push({ x: p.x + nx, y: p.y + ny });
    right.push({ x: p.x - nx, y: p.y - ny });
  });
  const base = { x: to.x - ux * head, y: to.y - uy * head };
  const wing = HEAD_HALF * width * scale;
  return toPoints([...left, { x: base.x - uy * wing, y: base.y + ux * wing }, to, { x: base.x + uy * wing, y: base.y - ux * wing }, ...right.reverse()]);
}

/** Shape of an arrow, as the points of one polygon. */
export const arrowShape = (line: ReturnType<typeof arrowLine>, width: number) => outline(arrowSpine(line, width), line, width);

/** The same arrow while it is being drawn: its head has gone through the part `progress` (0 to 1) of its way, and turns at a knight's elbow. */
export function growingArrow(line: ReturnType<typeof arrowLine>, width: number, progress: number): string {
  if (progress <= 0) return "";
  if (progress >= 1) return arrowShape(line, width);
  const track = arrowTrack(line, width);
  const reached = track.map(() => 0);
  for (let i = 1; i < track.length; i++) reached[i] = reached[i - 1] + Math.hypot(track[i].x - track[i - 1].x, track[i].y - track[i - 1].y);
  const at = (distance: number) => {
    const i = Math.max(1, reached.findIndex((d) => d >= distance));
    return between(track[i - 1], track[i], (distance - reached[i - 1]) / (reached[i] - reached[i - 1] || 1));
  };
  const tip = progress * reached[reached.length - 1];
  // The head grows out of the start, whole as soon as there is room for it.
  const head = Math.min(HEAD_LENGTH * width, tip * 0.8);
  const scale = head / (HEAD_LENGTH * width);
  const neck = tip - head + HEAD_NOTCH * width * scale;
  const to = at(tip);
  const base = at(tip - head);
  const norm = Math.hypot(to.x - base.x, to.y - base.y) || 1;
  return outline([...track.filter((_, i) => reached[i] < neck), at(neck)], { to, ux: (to.x - base.x) / norm, uy: (to.y - base.y) / norm }, width, scale);
}

/** Where the letter goes: just behind the head, which stays whole, so that the arrow reads as an arrow. */
export function labelPoint({ to, ux, uy, length }: ReturnType<typeof arrowLine>, width: number, shift: number) {
  const back = Math.min(HEAD_LENGTH * width + LABEL_RADIUS + 0.02 + shift, length);
  return { x: to.x - ux * back, y: to.y - uy * back };
}

/** Space kept between two letters, in squares. */
const LABEL_GAP = 0.06;

/** For each labelled arrow, the few squares its letter steps back so as not to cover an earlier one. */
export function labelShifts(arrows: { uci: string; offset?: number; bend?: boolean }[], rank: number): number[] {
  const placed: { x: number; y: number }[] = [];
  return arrows.map(({ uci, offset = 0, bend }) => {
    const line = arrowLine(squareCenter(uci.slice(0, 2), "white"), squareCenter(uci.slice(2, 4), "white"), offset, bend, arrowStop(uci, arrows.map((arrow) => arrow.uci)));
    const covers = (shift: number) => {
      const point = labelPoint(line, BEST_ARROW_WIDTHS[rank], shift);
      return placed.some((other) => Math.hypot(other.x - point.x, other.y - point.y) < 2 * LABEL_RADIUS + LABEL_GAP);
    };
    let shift = 0;
    while (shift < 0.6 && covers(shift)) shift += 0.05;
    placed.push(labelPoint(line, BEST_ARROW_WIDTHS[rank], shift));
    return shift;
  });
}
