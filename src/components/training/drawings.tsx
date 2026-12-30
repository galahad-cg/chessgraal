import type { ReactNode } from "react";
import { BOARD_KNIGHT, KNIGHT_EYE, PIECE_OUTLINES } from "../../lib/boardPieces";
import { CROWN_BACK, CROWN_FRONT } from "../../lib/crown";
import type { MasteryKind } from "../../lib/mastery";
import type { GamePhase } from "../../lib/phases";
import type { TacticThemeId } from "../../lib/tacticThemes";
import type { DayKind } from "../../lib/workshopOfDay";

export type DrawingId = "puzzle" | DayKind | GamePhase | TacticThemeId;

type Tone = "accent" | "deep" | "wood" | "page";

/** A piece of the board, centred on 50, y; its outline keeps the thickness of the other objects. */
function Piece({ kind, tone, y, size }: { kind: "P" | "R"; tone: Tone; y: number; size: number }) {
  return <path className={`is-${tone}`} d={PIECE_OUTLINES[kind]} transform={`translate(50 ${y}) scale(${size}) translate(-16 -15.5)`} style={{ strokeWidth: `calc(var(--draw-line) / ${size})` }} />;
}

/** The crown Galahad wears at mate, centred, its base at `y`. */
function Crown({ y, size }: { y: number; size: number }) {
  return <g transform={`translate(50 ${y}) scale(${size})`} style={{ strokeWidth: `calc(var(--draw-line) / ${size})` }} className="is-crown">
    {CROWN_BACK.map((d) => <path key={d} className="is-deep" d={d} />)}
    {CROWN_FRONT.map((d) => <path key={d} className="is-accent" d={d} />)}
  </g>;
}

/** Thick strokes with the outline of the other objects; what is drawn in one `d` merges into one shape. */
function Bar({ d, tone, width }: { d: string; tone: Tone; width: number }) {
  return <><path className="is-bar" d={d} style={{ strokeWidth: `calc(${width}px + 2 * var(--draw-line))` }} /><path className="is-bar" d={d} style={{ strokeWidth: width, stroke: `var(--draw-${tone})` }} /></>;
}

const LASSO = "M38 62C12 56 0 34 16 18C34 0 80 0 92 20C102 42 72 66 38 62C34 82 56 94 92 90";
const SHIELD = "M50 3C62 11 76 15 91 15V48C91 74 73 89 50 98C27 89 9 74 9 48V15C24 15 38 11 50 3Z";
const PICKET = "M0 98V20L11.5 5L23 20V98Z";

/** One quarter of the puzzle: a square with a knob on one inner side and a hollow on the other, so four turns of it interlock. */
const PUZZLE_PIECE = "M10 10H50V24C54 20 62 23 62 30S54 40 50 36V50H36C40 46 37 38 30 38S20 46 24 50H10Z";

const SWORD = <><path className="is-page" d="M41 64V8L50 -8L59 8V64Z" /><path className="is-fine" d="M50 10V60" /><path className="is-deep" d="M44 72H56V94H44Z" /><path className="is-accent" d="M24 62H76V73H24ZM42 98A8 8 0 1 0 58 98A8 8 0 1 0 42 98Z" /></>;

/** Drawing of each workshop that has a medal. */
export const WORKSHOP_SYMBOL: Record<MasteryKind, DrawingId> = { traps: "trap", openings: "opening", endgames: "endgame" };

/**
 * What each workshop, theme or phase is about, as an object in a 100 x 100 box: on the calendar page of its card and on its medal, so that both always match.
 * A piece only where it is the subject itself. The trap: a box propped on a stick over a knight (the one of the board). The endgame: a finish flag.
 */
export const DRAWINGS: Record<DrawingId, ReactNode> = {
  puzzle: <>
    <path className="is-deep" d={PUZZLE_PIECE} /><path className="is-page" d={PUZZLE_PIECE} transform="rotate(270 50 50)" /><path className="is-deep" d={PUZZLE_PIECE} transform="rotate(180 50 50)" />
    <path className="is-accent" d={PUZZLE_PIECE} transform="translate(9 -7) rotate(12 70 30) rotate(90 50 50)" />
  </>,
  opening: <g transform="translate(-10 -12)">
    <path className="is-deep" d="M8 28H112V102H8Z" /><path className="is-page" d="M60 32C48 20 28 19 15 22V93C28 90 48 91 60 101C72 91 92 90 105 93V22C92 19 72 20 60 32Z" />
    <path className="is-fine" d="M60 32V100M25 38C34 36 43 38 50 42M25 52C34 50 43 52 50 56M25 66C34 64 43 66 50 70" /><path className="is-accent" d="M78 21H92V56L85 49L78 56Z" />
  </g>,
  trap: <>
    <path className="is-fine" d="M-12 95H112" /><path className="is-deep" d="M3.1 30H12.1L7.1 95H-1.9Z" />
    <path className="is-wood" d="M83 94L2.2 28.6L22.3 3.7L103.1 69.1Z" /><path className="is-fine" d="M21.6 23.7L83.7 74" /><path className="is-deep" d="M82.4 94.8L73.8 87.9L95.2 61.4L103.8 68.4ZM10.1 36.3L1.5 29.3L22.9 2.9L31.5 9.8Z" />
    <g className="is-knight" transform="translate(6.5 48.500) scale(1.58)"><path className="is-accent" d={BOARD_KNIGHT.shape.body} /><path className="is-dark is-flat" d={KNIGHT_EYE} /></g>
  </>,
  endgame: <>
    <path className="is-page" d="M22 13L26.3 14.9L30.5 16.5L34.8 17.6L39 18L43.3 17.6L47.5 16.5L51.8 14.9L56 13L60.3 11.1L64.5 9.5L68.8 8.4L73 8L77.3 8.4L81.5 9.5L85.8 11.1L90 13L90 61L85.8 59.1L81.5 57.5L77.3 56.4L73 56L68.8 56.4L64.5 57.5L60.3 59.1L56 61L51.8 62.9L47.5 64.5L43.3 65.6L39 66L34.8 65.6L30.5 64.5L26.3 62.9L22 61Z" /><path className="is-dark is-flat" d="M22 13L26.3 14.9L30.5 16.5L34.8 17.6L39 18L39 34L34.8 33.6L30.5 32.5L26.3 30.9L22 29ZM56 13L60.3 11.1L64.5 9.5L68.8 8.4L73 8L73 24L68.8 24.4L64.5 25.5L60.3 27.1L56 29ZM39 34L43.3 33.6L47.5 32.5L51.8 30.9L56 29L56 45L51.8 46.9L47.5 48.5L43.3 49.6L39 50ZM73 24L77.3 24.4L81.5 25.5L85.8 27.1L90 29L90 45L85.8 43.1L81.5 41.5L77.3 40.4L73 40ZM22 45L26.3 46.9L30.5 48.5L34.8 49.6L39 50L39 66L34.8 65.6L30.5 64.5L26.3 62.9L22 61ZM56 45L60.3 43.1L64.5 41.5L68.8 40.4L73 40L73 56L68.8 56.4L64.5 57.5L60.3 59.1L56 61Z" /><path className="is-outline" d="M22 13L26.3 14.9L30.5 16.5L34.8 17.6L39 18L43.3 17.6L47.5 16.5L51.8 14.9L56 13L60.3 11.1L64.5 9.5L68.8 8.4L73 8L77.3 8.4L81.5 9.5L85.8 11.1L90 13L90 61L85.8 59.1L81.5 57.5L77.3 56.4L73 56L68.8 56.4L64.5 57.5L60.3 59.1L56 61L51.8 62.9L47.5 64.5L43.3 65.6L39 66L34.8 65.6L30.5 64.5L26.3 62.9L22 61Z" />
    <path className="is-accent" d="M15 6H22V97H15Z" />
  </>,
  middlegame: <><g transform="rotate(-42 50 50)">{SWORD}</g><g transform="rotate(42 50 50)">{SWORD}</g></>,
  // The sign of mate in chess notation.
  mate: <Bar d="M40 8L28 92M74 8L62 92M12 34H92M8 66H88" tone="accent" width={12} />,
  "back-rank": <>
    <path className="is-wood" d="M-4 40H104V53H-4ZM-4 72H104V85H-4Z" />
    {[3, 38.5, 74].map((x) => <path key={x} className={x === 38.5 ? "is-accent" : "is-deep"} d={PICKET} transform={`translate(${x} 0)`} />)}
  </>,
  smothered: <>
    <path className="is-deep" d="M0 8H34V29H0ZM68 8H100V29H68ZM17 29H51V50H17ZM0 50H34V71H0ZM68 50H100V71H68ZM51 71H85V92H51Z" /><path className="is-accent" d="M34 8H68V29H34ZM51 29H85V50H51ZM34 50H68V71H34ZM17 71H51V92H17Z" />
    <path className="is-wood" d="M0 29H17V50H0ZM85 29H100V50H85ZM0 71H17V92H0ZM85 71H100V92H85Z" />
  </>,
  fork: <g transform="translate(-1 6) rotate(32 50 50) translate(7.5 7) scale(.85)">
    <path className="is-deep" d="M44 50H56L58 98A8 8 0 0 1 42 98Z" /><path className="is-accent" d="M23 32L25 6L29 -12L34 6L36 25H44L46 6L50 -12L54 6L56 25H64L66 6L71 -12L75 6L77 32C77 48 64 56 50 56S23 48 23 32Z" />
  </g>,
  pin: <g transform="translate(0 3) rotate(32 50 50) translate(5 5) scale(.9)">
    <path className="is-page" d="M46 56H54L50 104Z" /><path className="is-accent" d="M36 14H64V36C76 41 81 49 81 60H19C19 49 24 41 36 36Z" /><path className="is-deep" d="M28 -1H72V15H28Z" />
  </g>,
  skewer: <g transform="rotate(42 50 50)">{SWORD}</g>,
  // A curtain drawn aside: the piece behind it attacks.
  discovered: <>
    <Piece kind="R" tone="accent" y={62} size={2.3} />
    <path className="is-deep" d="M0 14H40C38 38 24 52 9 58L13 96H0ZM100 14H60C62 38 76 52 91 58L87 96H100Z" /><path className="is-accent" d="M-5 3H105V16H-5Z" />
  </>,
  "double-check": <><Bar d="M2 54L22 76L58 26" tone="deep" width={13} /><Bar d="M38 62L54 80L98 22" tone="accent" width={13} /></>,
  intermezzo: <path className="is-accent" d="M59 3L13 57H43L34 98L87 41H56L67 3Z" />,
  // A gift: a piece to take for free.
  hanging: <>
    <path className="is-accent" d="M12 50H88V97H12Z" /><path className="is-deep" d="M41 50H59V97H41Z" />
    <path className="is-accent" d="M4 31H96V51H4Z" /><path className="is-deep" d="M41 31H59V51H41Z" />
    <path className="is-deep" d="M50 30C38 32 18 30 17 17C16 4 34 0 42 11C46 17 49 24 50 30ZM50 30C62 32 82 30 83 17C84 4 66 0 58 11C54 17 51 24 50 30Z" />
  </>,
  trapped: <>
    <Bar d="M31 5L50 21L69 5M31 95L50 79L69 95M5 31L21 50L5 69M95 31L79 50L95 69" tone="deep" width={7} />
    <path className="is-accent" d="M38 50A12 12 0 1 0 62 50A12 12 0 1 0 38 50Z" />
  </>,
  overload: <>
    <Bar d="M36 20A14 14 0 1 0 64 20A14 14 0 1 0 36 20Z" tone="wood" width={7} /><path className="is-deep" d="M20 36H80L98 99H2Z" />
    <path className="is-accent" d="M14.6 54H85.4L91.2 75H8.8Z" />
  </>,
  // A road sign.
  deflection: <g transform="translate(6 6) scale(.88)"><path className="is-accent" d="M45 -1Q50 -6 55 -1L101 45Q106 50 101 55L55 101Q50 106 45 101L-1 55Q-6 50 -1 45Z" /><path className="is-bar" d="M34 74V48H68M55 33L70 48L55 63" style={{ strokeWidth: 9 }} /></g>,
  // A lasso: the piece has no choice but to come. The dashes are the twist of the rope.
  attraction: <g transform="translate(5 5) scale(0.9)">
    <Bar d={LASSO} tone="accent" width={9} /><path className="is-bar" d={LASSO} style={{ strokeWidth: 9, strokeDasharray: "2.5 13", strokeLinecap: "butt" }} />
    <path className="is-deep" d="M27 54L46 51L49 69L30 72Z" />
  </g>,
  removal: <>
    <path className="is-deep" d="M46 5C36 11 24 15 9 15V48C9 73 25 87 44 95L53 75L38 58L54 40L41 24Z" transform="translate(-6 1) rotate(-7 30 95)" />
    <path className="is-accent" d="M50 3C62 11 76 15 91 15V48C91 74 73 89 50 98L60 76L45 58L61 40L48 24Z" transform="translate(6 1) rotate(8 70 95)" />
  </>,
  promotion: <><Piece kind="P" tone="deep" y={66} size={2.1} /><Crown y={35} size={4.6} /></>,
  defense: <><path className="is-deep" d={SHIELD} /><path className="is-accent is-flat" d="M50 5C62 13 76 17 89 17V48C89 73 72 87 50 96Z" /><path className="is-outline" d={SHIELD} /></>,
  // The king in the sights.
  "exposed-king": <g transform="translate(7 7) scale(0.86)">
    <path className="is-deep" fillRule="evenodd" d="M4 50A46 46 0 1 0 96 50A46 46 0 1 0 4 50ZM13 50A37 37 0 1 1 87 50A37 37 0 1 1 13 50Z" />
    <Bar d="M50 -2V14M50 86V102M-2 50H14M86 50H102" tone="deep" width={7} />
    <Crown y={65} size={5} />
  </g>,
};
