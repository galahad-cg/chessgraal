import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { BOARD_KNIGHT, KNIGHT_EYE } from "../../lib/boardPieces";
import type { DayKind } from "../../lib/workshopOfDay";

/** One quarter of the puzzle: a square with a knob on one inner side and a hollow on the other, so four turns of it interlock. */
const PUZZLE_PIECE = "M10 10H50V24C54 20 62 23 62 30S54 40 50 36V50H36C40 46 37 38 30 38S20 46 24 50H10Z";

/** What each workshop is about, in a 100 x 100 box: a puzzle, a book, a box propped on a stick over a knight (the one of the board), a finish flag, a finish flag. */
const OBJECTS: Record<"puzzle" | DayKind, ReactNode> = {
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
};

/** Picture of an exercise of the day still to play: today's page of a tear-off calendar. The position would give the exercise away, it shows once played. `icon`: a theme, by its own symbol. */
export function DayPagePicture({ kind, icon: Icon }: { kind: "puzzle" | DayKind; icon?: undefined } | { kind?: undefined; icon: LucideIcon }) {
  return <svg className="play-card-day" viewBox="0 0 120 120">
    <path className="is-under" d="M20 24H104V115H20Z" /><rect className="is-sheet" x="14" y="16" width="92" height="94" rx="7" />
    <path className="is-accent" d="M14 40V23A7 7 0 0 1 21 16H99A7 7 0 0 1 106 23V40Z" /><path className="is-ring" d="M36 8V25M84 8V25" />
    <text x="60" y="35" textAnchor="middle">{new Date().getDate()}</text>
    {Icon ? <g className="is-theme" transform="translate(34 48) scale(2.17)"><Icon size={24} strokeWidth={2.3} /></g>
      : <g transform="translate(28 43) scale(.64)">{OBJECTS[kind]}</g>}
  </svg>;
}
