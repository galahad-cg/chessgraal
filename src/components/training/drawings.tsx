import type { ReactNode } from "react";
import { BISHOP_SLIT, KNIGHT_EYE, KNIGHT_MARKS, PIECE_OUTLINES, PIECE_RELIEF } from "../../lib/boardPieces";
import { CROWN_BACK, CROWN_FRONT } from "../../lib/crown";
import type { WeaknessId } from "../../lib/diagnostic";
import { WEAKNESS_META } from "../../lib/diagnosticWeaknesses";
import { ENDGAME_FAMILIES, type EndgameFamily } from "../../lib/endgames";
import type { MasteryKind } from "../../lib/mastery";
import type { GamePhase } from "../../lib/phases";
import { TACTIC_THEMES, type TacticThemeId } from "../../lib/tacticThemes";
import type { DayKind } from "../../lib/workshopOfDay";

export type DrawingId = "puzzle" | "repertoire" | "favorites" | "rush" | "advantage" | EndgameFamily | DayKind | GamePhase | TacticThemeId;

type Tone = "accent" | "deep" | "page";

/** A piece of the board, centred on x, y; its outline keeps the thickness of the other objects. */
function Piece({ kind, tone, x = 50, y, size }: { kind: "P" | "R" | "B" | "N" | "Q"; tone: Tone; x?: number; y: number; size: number }) {
  return <g transform={`translate(${x} ${y}) scale(${size}) translate(-16 -15.5)`}>
    <path className={`is-${tone}`} d={PIECE_OUTLINES[kind]} style={{ strokeWidth: `calc(var(--draw-line) / ${size})` }} />
    <path className="is-shade" d={PIECE_RELIEF[kind].shade} /><path className="is-shine" d={PIECE_RELIEF[kind].shine} />
    {kind === "N" && <><path className="is-mark" d={KNIGHT_MARKS} /><path className="is-ink is-flat" d={KNIGHT_EYE} /></>}
    {kind === "B" && <path className="is-mark is-slit" d={BISHOP_SLIT} />}
  </g>;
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

/** A sign of the chess notation, in relief: its side, its rim, its face. */
function Sign({ d }: { d: string }) {
  return <><g transform="translate(5 6)"><Bar d={d} tone="deep" width={15} /></g><Bar d={d} tone="page" width={15} /><path className="is-bar" d={d} style={{ strokeWidth: 8, stroke: "var(--draw-accent)" }} /></>;
}

const LASSO = "M38 62C12 56 0 34 16 18C34 0 80 0 92 20C102 42 72 66 38 62C34 82 56 94 92 90";
const SHIELD = "M50 3C62 11 76 15 91 15V48C91 74 73 89 50 98C27 89 9 74 9 48V15C24 15 38 11 50 3Z";
const SHIELD_LEFT = "M46 5C36 11 24 15 9 15V48C9 73 25 87 44 95L53 75L38 58L54 40L41 24Z";
const SHIELD_RIGHT = "M50 3C62 11 76 15 91 15V48C91 74 73 89 50 98L60 76L45 58L61 40L48 24Z";
const PICKET = "M0 98V20L11.5 5L23 20V98Z";

/** One quarter of the puzzle: a square with a knob on one inner side and a hollow on the other, so four turns of it interlock. */
const PUZZLE_PIECE = "M10 10H50V24C54 20 62 23 62 30S54 40 50 36V50H36C40 46 37 38 30 38S20 46 24 50H10Z";

const SWORD = <>
  <path className="is-page" d="M41 64V8L50 -8L59 8V64Z" /><path className="is-shade" d="M50 -8L59 8V64H50Z" /><path className="is-fine" d="M50 10V60" />
  <path className="is-deep" d="M44 72H56V94H44Z" /><path className="is-accent" d="M24 62H76V73H24ZM42 98A8 8 0 1 0 58 98A8 8 0 1 0 42 98Z" /><path className="is-glint" d="M29 66H44" />
</>;

const QUESTION = "M-5.6 -3.6C-5.6 -11 5.6 -11 5.6 -4C5.6 .4 0 .4 0 5.2M0 10.6V10.7";
/** The question mark struck on a cup or a medal still to win, around the origin: its shade, then the mark. */
export const MYSTERY = <g className="mystery-mark"><path d={QUESTION} transform="translate(0 1.3)" /><path d={QUESTION} /></g>;

/** Drawing of each workshop that has a medal. */
export const WORKSHOP_SYMBOL: Record<MasteryKind, DrawingId> = { traps: "trap", openings: "opening", endgames: "endgame" };

/** Drawing of each weak point of the diagnosis. */
export const WEAKNESS_PICTURE: Record<WeaknessId, DrawingId> = { safety: "hanging", "missed-mate": "mate", calculation: "puzzle", conversion: "advantage", opening: "opening", endgame: "endgame" };

/** Drawing of the theme, endgame family or weak point a session is named after; `null` for any other name (a session paused in another language). */
export function sessionDrawing(name: string): DrawingId | null {
  const theme = TACTIC_THEMES.find(({ label }) => label === name)?.id ?? ENDGAME_FAMILIES.find(({ label }) => label === name)?.id;
  return theme ?? (Object.keys(WEAKNESS_PICTURE) as WeaknessId[]).map((id) => WEAKNESS_META[id].title === name ? WEAKNESS_PICTURE[id] : null).find(Boolean) ?? null;
}

/**
 * What each workshop, theme or phase is about, as an object in a 100 x 100 box: on the calendar page of its card and on its medal, so that both always match.
 * One palette for all, so that they read as one family: cream, accent and brown in each, inside the same dark outline; never a drawing in shades of a single colour.
 * A piece only where it is the subject itself. The trap: a box propped on a forked stick, set and empty, the cord running outwards to whoever pulls it (“trapped” is the same box fallen on its piece). The endgame: a finish flag.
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
  // A closed notebook, a label on its cover, its ribbon hanging out: the moves known by heart.
  repertoire: <g transform="translate(3 1)">
    <path className="is-page" d="M22 76H86V92H22C16 92 14 88 14 85S16 76 22 76Z" /><path className="is-fine" d="M24 80H84M24 86H84" />
    <path className="is-accent" d="M22 4H86V78H22C16 78 14 82 14 85S16 92 22 92H86V97H20C11 97 7 91 7 84V18C7 9 13 4 22 4Z" /><path className="is-deep" d="M22 4V78C16 78 14 82 14 85S16 92 22 92V97H20C11 97 7 91 7 84V18C7 9 13 4 22 4Z" />
    <path className="is-deep" d="M62 78H76V106L69 99L62 106Z" /><path className="is-shade" d="M62 78H76V84H62Z" />
    <path className="is-page" d="M34 18H74V44H34Z" /><path className="is-fine" d="M41 27H67M41 35H58" />
  </g>,
  // The star of the favourites button, cut in facets.
  favorites: <>
    <path className="is-page" d="M50 -1L65.9 31.2L101.4 36.3L75.7 61.3L81.7 96.7L50 80L18.3 96.7L24.3 61.3L-1.4 36.3L34.1 31.2Z" /><path className="is-accent" d="M50 13.5L61.5 37.2L87.6 40.8L68.5 59L73.2 85L50 72.5L26.8 85L31.5 59L12.4 40.8L38.5 37.2Z" />
    <path className="is-deep is-flat" d="M50 53L50 13.5L61.5 37.2ZM50 53L87.6 40.8L68.5 59ZM50 53L73.2 85L50 72.5ZM50 53L26.8 85L31.5 59ZM50 53L12.4 40.8L38.5 37.2Z" /><path className="is-outline" d="M50 13.5L61.5 37.2L87.6 40.8L68.5 59L73.2 85L50 72.5L26.8 85L31.5 59L12.4 40.8L38.5 37.2Z" />
    <path className="is-glint" d="M46 30L42 41.5" />
  </>,
  // A stopwatch: the case, the dial, the time gone by and the hand.
  rush: <>
    <path className="is-deep" d="M42 2H58V16H42ZM76 17L83 10L92 19L85 26Z" />
    <path className="is-accent is-dial" d="M8 56A42 42 0 1 0 92 56A42 42 0 1 0 8 56Z" /><path className="is-page" d="M18.5 56A31.5 31.5 0 1 0 81.5 56A31.5 31.5 0 1 0 18.5 56Z" />
    <path className="is-deep is-flat" d="M50 56V29A27 27 0 0 1 69.1 75.1Z" /><path className="is-fine" d="M50 80V83M23 56H26M74 56H77" />
    <path className="is-bar" d="M50 56L66 34" /><path className="is-ink" d="M46 56A4 4 0 1 0 54 56A4 4 0 1 0 46 56Z" /><path className="is-glint" d="M14.5 48A36.5 36.5 0 0 1 28 27" />
  </>,
  // A wooden box seen in volume, tipped up on its forked stick with its dark mouth open: its corner sits in the fork, one branch inside the box (under its shadow), the other outside; `trapped` shows the same one closed.
  trap: <g transform="translate(12 5) scale(.92)">
    <path className="is-fine" d="M-10 94H100" />
    <path className="is-deep" d="M2 88L34 43.3L81.5 31L49.5 75.7Z" /><path className="is-shade" d="M2 88L34 43.3L81.5 31L49.5 75.7Z" />
    <Bar d="M72 71C76 86 82 91 97 89" tone="accent" width={3} /><Bar d="M72 92L70 62M54 36L70 62L90 27" tone="deep" width={7} /><Bar d="M66 71H76" tone="accent" width={4} />
    <path className="is-shade" d="M34 43.3L81.5 31L69 48.5L27 59.5L2 88Z" />
    <path className="is-page" d="M34 43.3L81.5 31L66.1 16.2L24.3 27ZM24.3 27L66.1 16.2L50.8 1.4L14.7 10.8Z" /><path className="is-accent" d="M2 88L34 43.3L24.3 27L-4.6 67.4ZM-4.6 67.4L24.3 27L14.7 10.8L-11.2 46.8Z" /><path className="is-shade" d="M2 88L34 43.3L31.3 38.8L0.2 82.2Z" />
    <path className="is-deep" d="M2 88L6.2 82.2L-7.8 42.2L-11.2 46.8ZM29.9 49.1L34 43.3L14.7 10.8L11.3 15.4Z" />
  </g>,
  // Scales that tip: the advantage slips to the other side.
  advantage: <>
    <path className="is-fine" d="M10 31L-4 67M10 31L24 67M90 11L76 47M90 11L104 47" />
    <path className="is-deep" d="M45 20H55V90H45Z" /><path className="is-shade" d="M50 20H55V90H50Z" />
    <path className="is-accent" d="M26 99Q26 86 42 86H58Q74 86 74 99Z" /><path className="is-shade" d="M58 86Q74 86 74 99H60Q62 91 58 86Z" /><path className="is-glint" d="M35 93Q37 91 42 91" />
    <Bar d="M10 31L90 11" tone="accent" width={7} /><path className="is-deep" d="M41 21A9 9 0 1 0 59 21A9 9 0 1 0 41 21Z" /><path className="is-glint" d="M46 19Q48 17 50 17" />
    <path className="is-page" d="M-8 66H28Q26 82 10 82T-8 66Z" /><path className="is-shade" d="M14 66H28Q26 82 10 82Q16 78 14 66Z" />
    <path className="is-page" d="M72 46H108Q106 62 90 62T72 46Z" /><path className="is-shade" d="M94 46H108Q106 62 90 62Q96 58 94 46Z" />
  </>,
  endgame: <>
    <path className="is-page" d="M22 13L26.3 14.9L30.5 16.5L34.8 17.6L39 18L43.3 17.6L47.5 16.5L51.8 14.9L56 13L60.3 11.1L64.5 9.5L68.8 8.4L73 8L77.3 8.4L81.5 9.5L85.8 11.1L90 13L90 61L85.8 59.1L81.5 57.5L77.3 56.4L73 56L68.8 56.4L64.5 57.5L60.3 59.1L56 61L51.8 62.9L47.5 64.5L43.3 65.6L39 66L34.8 65.6L30.5 64.5L26.3 62.9L22 61Z" /><path className="is-dark is-flat" d="M22 13L26.3 14.9L30.5 16.5L34.8 17.6L39 18L39 34L34.8 33.6L30.5 32.5L26.3 30.9L22 29ZM56 13L60.3 11.1L64.5 9.5L68.8 8.4L73 8L73 24L68.8 24.4L64.5 25.5L60.3 27.1L56 29ZM39 34L43.3 33.6L47.5 32.5L51.8 30.9L56 29L56 45L51.8 46.9L47.5 48.5L43.3 49.6L39 50ZM73 24L77.3 24.4L81.5 25.5L85.8 27.1L90 29L90 45L85.8 43.1L81.5 41.5L77.3 40.4L73 40ZM22 45L26.3 46.9L30.5 48.5L34.8 49.6L39 50L39 66L34.8 65.6L30.5 64.5L26.3 62.9L22 61ZM56 45L60.3 43.1L64.5 41.5L68.8 40.4L73 40L73 56L68.8 56.4L64.5 57.5L60.3 59.1L56 61Z" /><path className="is-outline" d="M22 13L26.3 14.9L30.5 16.5L34.8 17.6L39 18L43.3 17.6L47.5 16.5L51.8 14.9L56 13L60.3 11.1L64.5 9.5L68.8 8.4L73 8L77.3 8.4L81.5 9.5L85.8 11.1L90 13L90 61L85.8 59.1L81.5 57.5L77.3 56.4L73 56L68.8 56.4L64.5 57.5L60.3 59.1L56 61L51.8 62.9L47.5 64.5L43.3 65.6L39 66L34.8 65.6L30.5 64.5L26.3 62.9L22 61Z" />
    <path className="is-shade" d="M43.3 17.6L47.5 16.5L51.8 14.9L56 13L60.3 11.1V59.1L56 61L51.8 62.9L47.5 64.5L43.3 65.6Z" />
    <path className="is-accent" d="M15 6H23V99H15Z" /><path className="is-shade" d="M19 6H23V99H19Z" /><path className="is-deep" d="M13 5A6 6 0 1 0 25 5A6 6 0 1 0 13 5Z" />
  </>,
  // Families of endgames: the pieces each is about, the second one behind.
  pions: <><Piece kind="P" tone="accent" x={72} y={44} size={2.3} /><Piece kind="P" tone="page" x={36} y={56} size={2.9} /></>,
  tours: <><Piece kind="R" tone="accent" x={73} y={44} size={2.3} /><Piece kind="R" tone="page" x={35} y={56} size={2.9} /></>,
  // The queen behind and smaller: the widest piece would hide the other two.
  pieces: <><Piece kind="Q" tone="deep" x={52} y={30} size={2.2} /><Piece kind="B" tone="page" x={30} y={57} size={2.7} /><Piece kind="P" tone="accent" x={74} y={62} size={2.3} /></>,
  mineures: <><Piece kind="N" tone="accent" x={71} y={46} size={2.4} /><Piece kind="B" tone="page" x={34} y={54} size={2.9} /></>,
  middlegame: <><g transform="rotate(-42 50 50)">{SWORD}</g><g transform="rotate(42 50 50)">{SWORD}</g></>,
  // The sign of mate in chess notation.
  mate: <g transform="translate(2 6) scale(.93)"><Sign d="M37 5L26 85M72 5L61 85M8 28H90M4 62H86" /></g>,
  "back-rank": <>
    <path className="is-deep" d="M-4 40H104V53H-4ZM-4 72H104V85H-4Z" /><path className="is-shade" d="M-4 47H104V53H-4ZM-4 79H104V85H-4Z" />
    {[3, 38.5, 74].map((x) => <g key={x} transform={`translate(${x} 0)`}>
      <path className={x === 38.5 ? "is-accent" : "is-page"} d={PICKET} /><path className="is-shade" d="M14 98V8L23 20V98Z" />
      <path className="is-glint" d="M5 23V36M5 58V68" /><path className="is-nail" d="M11.5 46.5h.01M11.5 78.5h.01" />
    </g>)}
  </>,
  smothered: <>
    <path className="is-deep" d="M0 8H42V36H0ZM68 36H100V64H68ZM42 64H100V92H42Z" /><path className="is-accent" d="M42 8H100V36H42ZM0 36H21V64H0ZM21 36H68V64H21ZM0 64H42V92H0Z" />
    <path className="is-shade" d="M0 28H100V36H0ZM0 56H100V64H0ZM0 84H100V92H0Z" /><path className="is-glint" d="M50 16H72M8 72H24" />
  </>,
  fork: <g transform="translate(-1 6) rotate(32 50 50) translate(7.5 7) scale(.85)">
    <path className="is-accent" d="M44 60H56L59 100A9 9 0 0 1 41 100Z" /><path className="is-shade" d="M51 60H56L59 100A9 9 0 0 1 50 109Z" /><path className="is-nail" d="M50 78h.01M50 95h.01" />
    <path className="is-page" d="M23 32L25 6L29 -12L34 6L36 25H44L46 6L50 -12L54 6L56 25H64L66 6L71 -12L75 6L77 32C77 48 64 56 50 56S23 48 23 32Z" />
    <path className="is-shade" d="M29 -12L34 6L36 25H31ZM50 -12L54 6L56 25H51ZM71 -12L75 6L77 32C77 48 64 56 50 56C62 50 68 40 69 25Z" />
    <path className="is-deep" d="M41 53H59V65H41Z" />
  </g>,
  pin: <g transform="translate(0 3) rotate(32 50 50) translate(5 5) scale(.9)">
    <path className="is-page" d="M43 56H57L50 108Z" /><path className="is-shade" d="M50 56H57L50 108Z" />
    <path className="is-page" d="M36 12H64V40H36Z" /><path className="is-accent" d="M36 34H64C76 39 81 48 81 60H19C19 48 24 39 36 34Z" /><path className="is-shade" d="M55 14H64V34C76 39 81 48 81 60H62C64 48 61 39 55 34ZM36 14H64V20H36Z" /><path className="is-glint" d="M27 53C29 47 32 43 37 41" />
    <path className="is-deep" d="M28 -1H72V15H28Z" /><path className="is-shade" d="M60 -1H72V15H60Z" /><path className="is-glint" d="M34 5H46" />
  </g>,
  skewer: <g transform="rotate(42 50 50)">{SWORD}</g>,
  // A curtain drawn aside: the piece behind it attacks.
  discovered: <>
    <Piece kind="R" tone="page" y={62} size={2.3} />
    {[undefined, "matrix(-1 0 0 1 100 0)"].map((side) => <g key={side ?? "left"} transform={side}>
      <path className="is-deep" d="M0 14H36C35 44 26 70 12 96H0Z" /><path className="is-shade" d="M26 14H36C35 44 26 70 12 96H4C18 70 26 44 26 14Z" />
    </g>)}
    <path className="is-accent" d="M-5 2H105V20H-5Z" /><path className="is-glint" d="M1 8H30" />
  </>,
  // The sign of double check in chess notation, of the family of the one of mate.
  "double-check": <Sign d="M26 40V86M3 63H49M70 8V54M47 31H93" />,
  intermezzo: <>
    <path className="is-deep" d="M59 3L13 57H43L34 98L87 41H56L67 3Z" transform="translate(7 5)" /><path className="is-accent" d="M59 3L13 57H43L34 98L87 41H56L67 3Z" /><path className="is-page is-flat" d="M58.5 8L18 55H45.5L40 80L55 48H49Z" /><path className="is-outline" d="M59 3L13 57H43L34 98L87 41H56L67 3Z" />
  </>,
  // The claw of an arcade machine about to take what nobody guards.
  hanging: <>
    <Piece kind="P" tone="accent" y={71} size={2} />
    <Bar d="M50 5V14" tone="deep" width={7} />
    {[undefined, "matrix(-1 0 0 1 100 0)"].map((side) => <g key={side ?? "left"} transform={side}>
      <path className="is-page" d="M36 17L7 34Q1 38 3 45L11 69L33 82L23 63L17 45L41 32Z" /><path className="is-shade" d="M41 32L17 45L23 63L33 82L18 67L9 43Z" /><path className="is-nail" d="M10 42h.01" />
    </g>)}
    <path className="is-deep" d="M30 14H70V24Q70 34 60 34H40Q30 34 30 24Z" /><path className="is-shade" d="M58 14H70V24Q70 34 60 34H54Q58 29 58 14Z" /><path className="is-glint" d="M36 20H47" />
  </>,
  // The trap has gone off: the same box stands closed on the ground, its stick and slack cord in front. What it caught stays hidden.
  trapped: <g transform="translate(5 -3) scale(.92)">
    <path className="is-page" d="M10.5 32.4L57 48.1L88.6 35L42 19.3Z" /><path className="is-deep" d="M57.6 93.4L99.1 76.2L93.8 55.6L57.3 70.8ZM57.3 70.8L93.8 55.6L88.6 35L57 48.1Z" /><path className="is-shade" d="M57.6 93.4L99.1 76.2L93.8 55.6L57.3 70.8ZM57.3 70.8L93.8 55.6L88.6 35L57 48.1Z" /><path className="is-accent" d="M0 74L57.6 93.4L57.3 70.8L5.3 53.2ZM5.3 53.2L57.3 70.8L57 48.1L10.5 32.4Z" /><path className="is-shade" d="M0 74L57.6 93.4L57.5 87.1L1.5 68.2Z" /><path className="is-deep" d="M0 74L7.5 76.5L16.6 34.4L10.5 32.4ZM50.1 90.9L57.6 93.4L57 48.1L51 46.1Z" />
    <Bar d="M52 92C40 100 30 82 16 92C10 96 4 97 0 95" tone="accent" width={3} /><Bar d="M42 95L76 89M97 76L76 89L99 97" tone="deep" width={7} /><Bar d="M56 87.5L57.5 97" tone="accent" width={4} />
  </g>,
  // More weight than the plank can bear.
  overload: <g transform="translate(3 7) scale(.94)">
    <path className="is-deep" d="M-2 76H12V100H-2ZM88 76H102V100H88Z" />
    <path className="is-accent" d="M-6 66L47 75L42 81L49 90L-6 79ZM106 66L53 75L58 82L49 90L106 79Z" /><path className="is-shade" d="M-6 73L44 84L49 90L-6 79ZM106 73L56 84L49 90L106 79Z" />
    <g transform="translate(12 -7) scale(.76 .82)">
      <Bar d="M36 20A14 14 0 1 0 64 20A14 14 0 1 0 36 20Z" tone="page" width={7} /><path className="is-deep" d="M20 36H80L98 99H2Z" />
      <path className="is-page" d="M14.6 54H85.4L91.2 75H8.8Z" /><path className="is-shade" d="M62 36H80L98 99H70Z" /><path className="is-glint" d="M26 44H42" />
    </g>
  </g>,
  // A road sign.
  deflection: <>
    <path className="is-deep" d="M45 70H55V104H45Z" /><path className="is-shade" d="M50 70H55V104H50Z" />
    <g transform="translate(9 -3) scale(.82)">
      <path className="is-page" d="M45 -1Q50 -6 55 -1L101 45Q106 50 101 55L55 101Q50 106 45 101L-1 55Q-6 50 -1 45Z" /><path className="is-shade" d="M50 -3L55 -1L101 45Q106 50 101 55L55 101Q50 106 45 101L40 96L88 50L45 7Z" />
      <path className="is-accent" d="M50 9L91 50L50 91L9 50Z" /><path className="is-glint" d="M20 47L42 25" /><path className="is-bar" d="M36 67V48H63M53 36L65 48L53 60" style={{ strokeWidth: 9 }} />
    </g>
  </>,
  // A lasso: the piece has no choice but to come. The dashes are the twist of the rope.
  attraction: <g transform="translate(5 5) scale(0.9)">
    <Bar d={LASSO} tone="page" width={10} /><path className="is-bar" d={LASSO} style={{ strokeWidth: 10, stroke: "var(--draw-accent)", strokeDasharray: "9 5", strokeLinecap: "butt" }} />
    <path className="is-glint" d="M20 17C28 10 40 6 52 6" /><path className="is-deep" d="M27 54L46 51L49 69L30 72Z" /><path className="is-shade" d="M28.5 63L47.7 60L49 69L30 72Z" /><path className="is-deep" d="M82 84L93 82L95 96L84 98Z" />
  </g>,
  removal: <>
    {[{ half: SHIELD_LEFT, tone: "is-deep", at: "translate(-6 1) rotate(-7 30 95)", inside: "translate(6.5 12) scale(.74)" }, { half: SHIELD_RIGHT, tone: "is-accent", at: "translate(6 1) rotate(8 70 95)", inside: "translate(19.5 12) scale(.74)" }].map(({ half, tone, at, inside }) => <g key={tone} transform={at}>
      <path className="is-page" d={half} /><path className={tone} d={half} transform={inside} />
    </g>)}
    <path className="is-glint" d="M14 30V46" />
  </>,
  promotion: <><Piece kind="P" tone="page" y={66} size={2.1} /><Crown y={35} size={4.6} /></>,
  defense: <>
    <path className="is-page" d={SHIELD} /><path className="is-shade" d="M50 3C62 11 76 15 91 15V48C91 74 73 89 50 98Z" />
    <g transform="translate(11.5 11) scale(.77)"><path className="is-deep" d={SHIELD} /><path className="is-accent is-flat" d="M50 5C62 13 76 17 89 17V48C89 73 72 87 50 96Z" /><path className="is-outline" d={SHIELD} /><path className="is-glint" d="M19 25V44" /></g>
  </>,
  // The king in the sights.
  "exposed-king": <g transform="translate(7 7) scale(0.86)">
    <path className="is-page" fillRule="evenodd" d="M4 50A46 46 0 1 0 96 50A46 46 0 1 0 4 50ZM13 50A37 37 0 1 1 87 50A37 37 0 1 1 13 50Z" />
    <Bar d="M50 -2V14M50 86V102M-2 50H14M86 50H102" tone="deep" width={7} /><path className="is-glint" d="M10 40C13 27 21 17 33 12" />
    <Crown y={65} size={5} />
  </g>,
};
