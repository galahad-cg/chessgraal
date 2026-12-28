import { useId, type CSSProperties, type ReactNode } from "react";
import type { MedalId } from "../../lib/themeRatings";
import { PIECE_OUTLINES } from "../../lib/boardPieces";
import { dayKey, weekDays } from "../../lib/dailyGoal";
import { hash } from "../../lib/puzzleModes";

/** The same bowl for every cup; `foot` runs from the left of the stem (36.5 54.5) to its right (43.5 54.5). */
const onFoot = (foot: string) => `M16 21C16 41 26 53 36.5 54.5${foot}C54 53 64 41 64 21Z`;
/** The feet, a little more at each step: a stub, a short stem, a tall one, a knop, a plinth, a plinth of two steps. */
const STUB = onFoot("C36 56 34.5 56.6 32.5 57C31 57.4 30.5 58.2 30.5 60H49.5C49.5 58.2 49 57.4 47.5 57C45.5 56.6 44 56 43.5 54.5");
const SHORT = onFoot("V60.5C36 64.5 33 67 27 68.2C24.8 68.7 24 70.8 24 73.5H56C56 70.8 55.2 68.7 53 68.2C47 67 44 64.5 43.5 60.5V54.5");
const TALL = onFoot("V63C36 68 33 71.5 25 73C22.5 73.5 22 76 22 79H58C58 76 57.5 73.5 55 73C47 71.5 44 68 43.5 63V54.5");
const KNOP = "L36.5 57.5C33.5 58 33.5 62 36.5 62.5", KNOP_BACK = "C46.5 62 46.5 58 43.5 57.5L43.5 54.5";
const KNOPPED = onFoot(`${KNOP}C36 68 33 71.5 25 73C22.5 73.5 22 76 22 79H58C58 76 57.5 73.5 55 73C47 71.5 44 68 43.5 62.5${KNOP_BACK}`);
const PLINTH = onFoot(`${KNOP}C36 66.5 33 69 27 70C25 70.4 24 71.5 24 73.5H18.5V79H61.5V73.5H56C56 71.5 55 70.4 53 70C47 69 44 66.5 43.5 62.5${KNOP_BACK}`);
const STEPS = onFoot(`${KNOP}C36 65 33.5 66.6 29.5 67.2C27.8 67.5 27 68.3 27 69.5H21.5V74H15V79H65V74H58.5V69.5H53C53 68.3 52.2 67.5 50.5 67.2C46.5 66.6 44 65 43.5 62.5${KNOP_BACK}`);
const RINGS = { d: "M18 28C8 25 8 40 21 40M62 28C72 25 72 40 59 40", width: 3 };
const HANDLES = { d: "M18 28C5 24 5 45 23 44M62 28C75 24 75 45 57 44", width: 3 };

type Drawing = {
  /** Piece engraved on the bowl, in the order of their value; none on the first cup. */
  piece?: "P" | "N" | "B" | "R" | "Q" | "K";
  /** Outline of the bowl, the stem and the foot. */
  body: string;
  /** How far a shorter cup comes down to stand on the same line as the others. */
  drop?: number;
  /** Handles, drawn as thick strokes behind the bowl. */
  handles?: { d: string; width: number };
  /** Crown behind the rim. */
  crown?: string;
  /** Ornaments, over the cup. */
  front?: ReactNode;
};

const SCROLLS = { d: "M17 27C6 20 1 31 7 38C11 43 17 44 23 45M12 31C10 30 8.5 32 10 34M63 27C74 20 79 31 73 38C69 43 63 44 57 45M68 31C70 30 71.5 32 70 34", width: 2.6 };
/** Lines engraved under the rim, under the piece and on the foot. */
const RIM_LINE = "M17 27.5C26 31 54 31 63 27.5";
const BOWL_LINES = RIM_LINE + "M28 49C35 53 45 53 52 49";
const STONE = <circle className="cup-gem" data-gem="red" cx="40" cy="60" r="2.6" />;

const CROWN = "M20 21L18 7L29 13L40 3L51 13L62 7L60 21Z";
/** Sparkles around the last cup, clockwise from the top left. */
const SPARKS = ["M7 9Q7 14 12 14Q7 14 7 19Q7 14 2 14Q7 14 7 9Z", "M74 12Q74 16 78 16Q74 16 74 20Q74 16 70 16Q74 16 74 12Z", "M70 57.5Q70 62 74.5 62Q70 62 70 66.5Q70 62 65.5 62Q70 62 70 57.5Z", "M11 56.5Q11 60 14.5 60Q11 60 11 63.5Q11 60 7.5 60Q11 60 11 56.5Z"];
const PLINTH_FRONT = <><path className="cup-engraving" d={BOWL_LINES + "M24 73.5H56"} />{STONE}</>;
const CROWN_STONE = <circle className="cup-gem" data-gem="blue" cx="40" cy="11.5" r="2.4" />;

/**
 * One cup, richer at each step: it keeps what the one before had, or a grander version of it, and adds to it.
 * Plastic: bare and matt, on a stub of a foot. Wood: a short stem, varnish, a piece engraved. Bronze: a tall stem, small handles. Silver: large handles, engraved lines, a knop.
 * Gold: scrolls, one more line, a stone, a plinth. Platinum: a crown. Diamond: two more stones, a second step under the plinth, sparkles.
 * The piece engraved goes up too, from the pawn to the king.
 */
const CUPS: Record<MedalId, Drawing> = {
  plastic: { body: STUB, drop: 19 },
  wood: { piece: "P", body: SHORT, drop: 5.5 },
  bronze: { piece: "N", body: TALL, handles: RINGS },
  silver: { piece: "B", body: KNOPPED, handles: HANDLES, front: <path className="cup-engraving" d={RIM_LINE + "M25 74.5H55"} /> },
  gold: { piece: "R", body: PLINTH, handles: SCROLLS, front: PLINTH_FRONT },
  platinum: {
    piece: "Q",
    body: PLINTH,
    handles: SCROLLS,
    crown: CROWN,
    front: <>{PLINTH_FRONT}{CROWN_STONE}</>,
  },
  diamond: {
    piece: "K",
    body: STEPS,
    handles: SCROLLS,
    crown: CROWN,
    front: <><path className="cup-engraving" d={BOWL_LINES + "M27 69.5H53M21.5 74H58.5"} />{STONE}{CROWN_STONE}
      <circle className="cup-gem" data-gem="blue" cx="24" cy="14.2" r="1.9" /><circle className="cup-gem" data-gem="blue" cx="56" cy="14.2" r="1.9" />
      {SPARKS.map((d, i) => <path key={d} className="cup-spark" style={{ "--i": i } as CSSProperties} d={d} />)}</>,
  },
};

/** Where a sweet rests, its tilt, and its turn to drop. */
type Sweet = { x: number; y: number; tilt: number; turn: number };
/** The first ones fill the bottom of the bowl, out of sight behind its front. */
const SUNK: Sweet[] = [
  { x: 38, y: 35, tilt: 40, turn: 0 },
  { x: 45, y: 35, tilt: -20, turn: 1 },
  { x: 33, y: 35, tilt: 10, turn: 2 },
  { x: 48, y: 35, tilt: 65, turn: 3 },
  { x: 40, y: 35, tilt: -50, turn: 4 },
];
/** The heap on top of them, from the back to the front: a lollipop, then wrapped sweets. */
const LOLLIPOP: Sweet = { x: 51, y: 24, tilt: 20, turn: 7 };
const HEAP: Sweet[] = [
  { x: 34, y: 14.5, tilt: -28, turn: 5 },
  { x: 46, y: 14.5, tilt: 24, turn: 6 },
  { x: 28.5, y: 19.5, tilt: 14, turn: 8 },
  { x: 52, y: 19.5, tilt: -30, turn: 9 },
  { x: 40.5, y: 19, tilt: 68, turn: 10 },
];
const CANDY_COLORS = ["pink", "red", "orange", "yellow", "green", "blue", "violet"];
/** The colours shuffled by a seed: a heap takes the first ones, never the same twice. */
const drawColors = (seed: string) => CANDY_COLORS.map((color) => ({ color, rank: hash(`${color}|${seed}`) })).sort((a, b) => a.rank - b.rank).map(({ color }) => color);

const WRAPPED = <>
  <path d="M-4 0L-9.5 -3.6L-8.4 0L-9.5 3.6ZM4 0L9.5 -3.6L8.4 0L9.5 3.6Z" />
  <circle r="5" />
  <path className="cup-candy-shine" d="M-2.6 -1.6A3.2 3.2 0 0 1 .4 -3.1" />
</>;

/** The sweets that drop into the bowl one by one, the bottom first, then the heap. Their colours change every week, and stay the same wherever that week's cup is shown. */
function Candies({ monday }: { monday: Date }) {
  const heap = drawColors(dayKey(monday));
  const sunk = drawColors(`${dayKey(monday)}|sunk`);
  const drop = ({ x, y, tilt, turn }: Sweet, color: string, shape: ReactNode, atBottom = false) => <g key={turn} transform={`translate(${x} ${y})`}>
    <g className={atBottom ? "cup-candy is-sunk" : "cup-candy"} data-candy={color} style={{ "--i": turn } as CSSProperties}><g transform={`rotate(${tilt})`}>{shape}</g></g>
  </g>;
  return <>
    {SUNK.map((sweet, i) => drop(sweet, sunk[i], WRAPPED, true))}
    {drop(LOLLIPOP, heap[HEAP.length], <>
      <path className="cup-candy-stick" d="M-1 0V-16H1V0Z" />
      <circle cy="-21" r="7.5" />
      <path className="cup-candy-shine" d="M0 -21C1.4 -22.6 3 -20.4 1.4 -18.8C-.6 -17 -4 -18.6 -3.8 -21.6C-3.6 -25 .6 -26.6 3.4 -24.6C4.6 -23.7 5.2 -22.4 5.2 -21" />
    </>)}
    {HEAP.map((sweet, i) => drop(sweet, heap[i], WRAPPED))}
  </>;
}
/** All that is above the front lip of the bowl, which hides the bottom of the sweets. */
const ABOVE_LIP = "M-20 -120H100V21.6H60A20 3.2 0 0 1 20 21.6H-20Z";

/** A week's cup: in its material once won, its outline before. `engraved` adds what is unreadable on a small one: the piece, or the sweets in the plastic bowl, in the colours of the week of `monday` (this week by default). Decorative: the text next to it says the same. */
export default function WeekCup({ cup, won, engraved = false, monday }: { cup: MedalId; won: boolean; engraved?: boolean; monday?: Date }) {
  const clip = useId();
  const { piece, body, drop, handles, crown, front } = CUPS[cup];
  return <svg className="week-cup" data-metal={won ? cup : "none"} viewBox="0 0 80 82" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g transform={drop ? `translate(0 ${drop})` : undefined}>{won ? <>
      <clipPath id={clip}><path d={body} /></clipPath>
      {crown && <path className="metal-base metal-line" d={crown} />}
      {handles && <><path className="cup-handle-line" d={handles.d} strokeWidth={handles.width + 3} /><path className="cup-handle" d={handles.d} strokeWidth={handles.width} /></>}
      <path className="metal-base" d={body} />
      <g clipPath={`url(#${clip})`}>
        <path className="metal-shade" d="M48 18C50 38 46 50 41 56V80H68V18Z" opacity=".6" />
        {cup !== "plastic" && <path className="metal-light" d="M21 24C22 38 27 46 33 51C28.5 44 26.5 35 26.5 24Z" />}
      </g>
      {front}
      <path className="metal-line" d={body} />
      <ellipse className="metal-light metal-line" cx="40" cy="21" rx="24" ry="5" />
      <ellipse className="metal-dark" cx="40" cy="21.6" rx="20" ry="3.2" />
      {engraved && cup === "plastic" && <>
        <clipPath id={`${clip}-lip`}><path d={ABOVE_LIP} /></clipPath>
        <g clipPath={`url(#${clip}-lip)`}><Candies monday={monday ?? weekDays([])[0].date} /></g>
      </>}
      {engraved && piece && <path className="metal-dark" d={PIECE_OUTLINES[piece]} transform="translate(31 31.5) scale(.56)" />}
    </> : <>
      {crown && <path className="metal-empty" d={crown} />}
      {handles && <path className="metal-empty cup-handle-empty" d={handles.d} />}
      <path className="metal-empty" d={body} />
      <ellipse className="metal-empty" cx="40" cy="21" rx="24" ry="5" />
    </>}</g>
  </svg>;
}
