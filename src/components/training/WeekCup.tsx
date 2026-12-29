import { useId, type CSSProperties, type ReactNode } from "react";
import type { MedalId } from "../../lib/themeRatings";
import Gem from "./Gem";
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

/** The queen and the king of the board lose their thin points and their inner lines once engraved: here both stand on the same collar, narrow waist and base, under a crown that reads by its outline. */
const ROYAL_BODY = "M9.4 18H22.6V20H9.4ZM12 20H20C20.3 22.4 21.6 24.2 23.6 25.4H8.4C10.4 24.2 11.7 22.4 12 20ZM6.5 29.5L6.8 26.9C6.9 26 7.9 25.4 9 25.2H23C24.1 25.4 25.1 26 25.2 26.9L25.5 29.5Z";
/** Five points, each with its ball. */
const QUEEN = [[4.8, 8], [10.2, 5], [16, 3.8], [21.8, 5], [27.2, 8]].map(([x, y]) => `M${x - 2} ${y}a2 2 0 0 1 4 0a2 2 0 0 1 -4 0Z`).join("")
  + "M4.8 8L10.2 13.5V5L14 12.5L16 3.8L18 12.5L21.8 5V13.5L27.2 8L22.6 18H9.4Z" + ROYAL_BODY;
/** A cross over a flared crown with a domed top. */
const KING = "M14.6 1.4H17.4V3.6H20.2V6.2H17.4V8.2C20.4 8.4 22.6 9.2 23.4 10.6H25.6V12.6H24.8L22 18H10L7.2 12.6H6.4V10.6H8.6C9.4 9.2 11.6 8.4 14.6 8.2V6.2H11.8V3.6H14.6Z" + ROYAL_BODY;
const ENGRAVED: typeof PIECE_OUTLINES = { ...PIECE_OUTLINES, Q: QUEEN, K: KING };

type Drawing = {
  /** Piece engraved on the bowl, in the order of their value; none on the first cup. */
  piece?: "P" | "N" | "B" | "R" | "Q" | "K";
  /** Outline of the bowl, the stem and the foot. */
  body: string;
  /** How far a shorter cup comes down to stand on the same line as the others. */
  drop?: number;
  /** Handles, drawn as thick strokes behind the bowl. */
  handles?: { d: string; width: number };
  /** How the material takes the light. */
  light: ReactNode;
  /** Ornaments, over the cup. */
  front?: ReactNode;
};

const SCROLLS = { d: "M17 27C6 20 1 31 7 38C11 43 17 44 23 45M12 31C10 30 8.5 32 10 34M63 27C74 20 79 31 73 38C69 43 63 44 57 45M68 31C70 30 71.5 32 70 34", width: 2.6 };
/** Lines engraved under the rim, under the piece and on the foot. */
const RIM_LINE = "M17 27.5C26 31 54 31 63 27.5";
const BOWL_LINES = RIM_LINE + "M28 49C35 53 45 53 52 49";
/** Reflection on the plastic bowl. */
const SHINE = "M22.5 29C23.5 35 25.5 40 28.8 44M32 47.6L32.3 47.9";
/** Grain of the wooden cup, down the bowl and along its foot. */
const GRAIN = "M23 20C24.5 34 29 45 38 56M30.5 20C31 28 32.5 33 34 37M49 20C49.5 34 47 46 42 56M57 20C56.5 31 54 41 48 50M40 24V30M38.6 56V66M42 58C42 64 45 68 51 70.5M35 70.5H45";
const SIDE_SHADE = <path className="metal-shade" d="M48 18C50 38 46 50 41 56V80H68V18Z" opacity=".6" />;
const PLASTIC = <>{SIDE_SHADE}<path className="plastic-shine" d={SHINE} /></>;
const WOOD = <>{SIDE_SHADE}<path className="metal-light" d="M21 24C22 38 27 46 33 51C28.5 44 26.5 35 26.5 24Z" /><path className="wood-grain" d={GRAIN} /></>;
/** A line down the cup, from the rim to the foot, at `f` of the half width: -1 on the left edge, 1 on the right one. */
const down = (f: number) => `M${40 + 24 * f} 20C${40 + 24 * f} 41 ${40 + 14 * f} 53 ${40 + 3.5 * f} 54.5V62.5C${40 + 4 * f} 68 ${40 + 7 * f} 71.5 ${40 + 15 * f} 73L${40 + 25 * f} 80`;
/** A reflection that follows the shape of the cup between two of these lines. */
const band = (a: number, b: number) => `${down(a)}L${40 + 25 * b} 80L${40 + 15 * b} 73C${40 + 7 * b} 71.5 ${40 + 4 * b} 68 ${40 + 3.5 * b} 62.5V54.5C${40 + 14 * b} 53 ${40 + 24 * b} 41 ${40 + 24 * b} 20Z`;
/** A point of the bowl, `t` from the rim (0) to the stem (1). */
const onBowl = (f: number, t: number) => {
  const at = (a: number, b: number, c: number, d: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
  return `${(40 + f * at(24, 24, 14, 3.5)).toFixed(2)} ${at(21, 41, 53, 54.5).toFixed(2)}`;
};
/** Bronze: satin, wide soft reflections one inside the other, a copper one in the shade. */
const BRONZE = <><path className="metal-shade" d={band(-1.1, -.9)} opacity=".6" /><path className="metal-light" d={band(-.84, -.3)} opacity=".45" /><path className="metal-light" d={band(-.74, -.48)} opacity=".85" />
  <path className="metal-shade" d={band(.3, 1.1)} opacity=".45" /><path className="metal-shade" d={band(.52, 1.1)} opacity=".6" /><path className="metal-base" d={band(.8, .93)} /></>;
/** Silver and gold: polished like a mirror, dark at both edges, a sharp white streak, light thrown back in the shade. */
const POLISHED = <><path className="metal-shade" d={band(-1.1, -.88)} opacity=".8" /><path className="metal-light" d={band(-.88, -.42)} /><path className="metal-glint" d={band(-.74, -.6)} />
  <path className="metal-shade" d={band(.4, 1.1)} opacity=".55" /><path className="metal-shade" d={band(.58, .8)} /><path className="metal-light" d={band(.8, .92)} opacity=".85" /></>;
/** Platinum: satin, brushed from the rim to the foot. */
const BRUSHED = <><path className="metal-light" d={band(-.9, -.3)} /><path className="metal-shade" d={band(.45, 1.1)} opacity=".75" /><path className="metal-light" d={band(.78, .92)} opacity=".8" />
  <path className="brushed" d={[-.94, -.82, -.7, -.62, -.5, -.38, -.2, -.05, .12, .26, .38, .5, .6, .7, .95].map(down).join("")} /></>;
/** Diamond: cut in triangles, each one with its own light. */
const CUT = (() => {
  const wide = [-1, -.5, 0, .5, 1], between = [-1, -.75, -.25, .25, .75, 1], rows = [0, .24, .52, .8, 1];
  const facets: { d: string; tone: number }[] = [];
  for (let row = 0; row < rows.length - 1; row++) {
    const [top, bottom] = row % 2 ? [between, wide] : [wide, between];
    const add = (a: number, b: number, tip: number, flat: number, point: number, turned: number) => facets.push({ d: `M${onBowl(a, flat)}L${onBowl(b, flat)}L${onBowl(tip, point)}Z`, tone: (a + b + tip) / 3 + turned + rows[row] * .25 });
    const nearest = (points: number[], x: number) => points.reduce((best, f) => Math.abs(f - x) < Math.abs(best - x) ? f : best);
    for (let i = 1; i < top.length; i++) add(top[i - 1], top[i], nearest(bottom, (top[i - 1] + top[i]) / 2), rows[row], rows[row + 1], -.28);
    for (let i = 1; i < bottom.length; i++) add(bottom[i - 1], bottom[i], nearest(top, (bottom[i - 1] + bottom[i]) / 2), rows[row + 1], rows[row], .22);
  }
  const drawn = (from: number, to: number) => facets.filter(({ tone }) => tone >= from && tone < to).map(({ d }) => d).join("");
  return <><path className="metal-light" d={band(-.85, -.3)} /><path className="metal-shade" d={band(.35, 1.1)} opacity=".8" />
    <path className="metal-base" d={drawn(-9, 9)} /><path className="metal-glint" d={drawn(-9, -.62)} /><path className="metal-light" d={drawn(-.62, -.1)} /><path className="metal-shade" d={drawn(.36, .7)} opacity=".6" /><path className="metal-shade" d={drawn(.7, 9)} />
    <path className="cut-edge" d={drawn(-9, 9)} /></>;
})();

/** Sparkles around the last cup, clockwise from the top left. */
const SPARKS = ["M7 9Q7 14 12 14Q7 14 7 19Q7 14 2 14Q7 14 7 9Z", "M74 12Q74 16 78 16Q74 16 74 20Q74 16 70 16Q74 16 74 12Z", "M70 57.5Q70 62 74.5 62Q70 62 70 66.5Q70 62 65.5 62Q70 62 70 57.5Z", "M11 56.5Q11 60 14.5 60Q11 60 11 63.5Q11 60 7.5 60Q11 60 11 56.5Z"];
/** The opening: the far wall catches the light under the rim, then the inside darkens towards the bottom. */
const OPENING = { cx: 40, cy: 21.4, rx: 20.4, ry: 3.5 };
/** Where the stone sits, the same on the two cups that have one. */
const SETTING = { x: 40, y: 60, size: 2.4 };
const STEPS_LINES = <path className="cup-engraving" d={BOWL_LINES + "M27 69.5H53M21.5 74H58.5"} />;

/**
 * One cup, richer at each step: it keeps what the one before had, or a grander version of it, and adds to it.
 * Plastic: bare and shiny, on a stub of a foot. Wood: a short stem, its grain, a piece engraved. Bronze: satin, a tall stem, small handles. Silver: polished, large handles, engraved lines, a knop.
 * Gold: scrolls, one more line, a plinth. Platinum: brushed, an emerald on the knop, a second step under the plinth. Diamond: cut in facets, a ruby, sparkles.
 * One stone at most, rarer each time: more of them compete with the piece. The piece engraved goes up too, from the pawn to the king.
 */
const CUPS: Record<MedalId, Drawing> = {
  plastic: { light: PLASTIC, body: STUB, drop: 19 },
  wood: { light: WOOD, piece: "P", body: SHORT, drop: 5.5 },
  bronze: { light: BRONZE, piece: "N", body: TALL, handles: RINGS },
  silver: { light: POLISHED, piece: "B", body: KNOPPED, handles: HANDLES, front: <path className="cup-engraving" d={RIM_LINE + "M25 74.5H55"} /> },
  gold: { light: POLISHED, piece: "R", body: PLINTH, handles: SCROLLS, front: <path className="cup-engraving" d={BOWL_LINES + "M24 73.5H56"} /> },
  platinum: {
    light: BRUSHED,
    piece: "Q",
    body: STEPS,
    handles: SCROLLS,
    front: <>{STEPS_LINES}<Gem stone="emerald" {...SETTING} /></>,
  },
  diamond: {
    light: CUT,
    piece: "K",
    body: STEPS,
    handles: SCROLLS,
    front: <>{STEPS_LINES}<Gem stone="ruby" {...SETTING} />
      {SPARKS.map((d, i) => <path key={d} className="cup-spark" style={{ "--i": i } as CSSProperties} d={d} />)}</>,
  },
};

/** Where a sweet rests, its tilt, and its turn to drop. */
type Sweet = { x: number; y: number; tilt: number; turn: number };
/** Five big sweets that fill the bowl and rise a little above its rim, from the back to the front. */
const SWEETS: Sweet[] = [
  { x: 32, y: 17.5, tilt: 58, turn: 0 },
  { x: 47, y: 17.5, tilt: 4, turn: 1 },
  { x: 26.5, y: 22, tilt: 62, turn: 2 },
  { x: 53.5, y: 22, tilt: -58, turn: 3 },
  { x: 40, y: 22.5, tilt: 84, turn: 4 },
];
/** The lollipop comes last, planted behind them. */
const LOLLIPOP: Sweet = { x: 50, y: 22.5, tilt: 18, turn: 5 };
const CANDY_COLORS = ["pink", "red", "orange", "yellow", "green", "blue", "violet"];
/** The colours shuffled by a seed: the sweets take the first ones, never the same twice. */
const drawColors = (seed: string) => CANDY_COLORS.map((color) => ({ color, rank: hash(`${color}|${seed}`) })).sort((a, b) => a.rank - b.rank).map(({ color }) => color);

const WRAPPED = <>
  <path d="M-6 0L-12.5 -5L-11 0L-12.5 5ZM6 0L12.5 -5L11 0L12.5 5Z" />
  <circle r="7.5" />
  <path className="cup-candy-shine" d="M-4 -2.4A4.7 4.7 0 0 1 .6 -4.6" />
</>;

/** The sweets that drop into the bowl one by one. Their colours change every week, and stay the same wherever that week's cup is shown. */
function Candies({ monday }: { monday: Date }) {
  const colors = drawColors(dayKey(monday));
  const drop = ({ x, y, tilt, turn }: Sweet, color: string, shape: ReactNode) => <g key={turn} transform={`translate(${x} ${y})`}>
    <g className="cup-candy" data-candy={color} style={{ "--i": turn } as CSSProperties}><g transform={`rotate(${tilt})`}>{shape}</g></g>
  </g>;
  return <>
    {drop(LOLLIPOP, colors[SWEETS.length], <>
      <path className="cup-candy-stick" d="M-1 0V-16H1V0Z" />
      <circle cy="-21" r="7.5" />
      <path className="cup-candy-shine" d="M0 -21C1.4 -22.6 3 -20.4 1.4 -18.8C-.6 -17 -4 -18.6 -3.8 -21.6C-3.6 -25 .6 -26.6 3.4 -24.6C4.6 -23.7 5.2 -22.4 5.2 -21" />
    </>)}
    {SWEETS.map((sweet, i) => drop(sweet, colors[i], WRAPPED))}
  </>;
}
/** All that is above the front lip of the bowl, which hides the bottom of the sweets. */
const ABOVE_LIP = "M-20 -120H100V21.6H60A20 3.2 0 0 1 20 21.6H-20Z";

/** A week's cup: in its material once won, its outline before. `engraved` adds what is unreadable on a small one: the piece, or the sweets in the plastic bowl, in the colours of the week of `monday` (this week by default). Decorative: the text next to it says the same. */
export default function WeekCup({ cup, won, engraved = false, monday }: { cup: MedalId; won: boolean; engraved?: boolean; monday?: Date }) {
  const clip = useId();
  const { light, piece, body, drop, handles, front } = CUPS[cup];
  return <svg className="week-cup" data-metal={won ? cup : "none"} data-engraved={engraved || undefined} viewBox="0 0 80 82" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g transform={drop ? `translate(0 ${drop})` : undefined}>{won ? <>
      <clipPath id={clip}><path d={body} /></clipPath>
      {handles && <><path className="cup-handle-line" d={handles.d} strokeWidth={handles.width + 3} /><path className="cup-handle" d={handles.d} strokeWidth={handles.width} /><path className="cup-handle-light" d={handles.d} /></>}
      <path className="metal-base" d={body} />
      <g clipPath={`url(#${clip})`}>
        {light}
      </g>
      {front}
      <path className="metal-line" d={body} />
      <ellipse className="metal-light metal-line" cx="40" cy="21" rx="24" ry="5" />
      <clipPath id={`${clip}-inside`}><ellipse {...OPENING} /></clipPath>
      <g clipPath={`url(#${clip}-inside)`}>
        <ellipse className="metal-shade" {...OPENING} />
        <ellipse className="cup-hollow" cx="40" cy="23.6" rx="19.6" ry="4.1" />
        <ellipse className="cup-depth" cx="40" cy="25.2" rx="17" ry="3.7" />
      </g>
      {engraved && cup === "plastic" && <>
        <clipPath id={`${clip}-lip`}><path d={ABOVE_LIP} /></clipPath>
        <g clipPath={`url(#${clip}-lip)`}><Candies monday={monday ?? weekDays([])[0].date} /></g>
      </>}
      {engraved && piece && <path className="metal-dark" d={ENGRAVED[piece]} transform="translate(31 31.5) scale(.56)" />}
    </> : <>
      {handles && <path className="metal-empty cup-handle-empty" d={handles.d} />}
      <path className="metal-empty" d={body} />
      <ellipse className="metal-empty" cx="40" cy="21" rx="24" ry="5" />
    </>}</g>
  </svg>;
}
