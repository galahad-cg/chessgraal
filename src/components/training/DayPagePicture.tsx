import { DRAWINGS, type DrawingId } from "./drawings";

/** Picture of an exercise of the day still to play: today's page of a tear-off calendar. The position would give the exercise away, it shows once played. */
export function DayPagePicture({ kind }: { kind: DrawingId }) {
  return <svg className="play-card-day" viewBox="0 0 120 120">
    <path className="is-under" d="M20 24H104V115H20Z" /><rect className="is-sheet" x="14" y="16" width="92" height="94" rx="7" />
    <path className="is-accent" d="M14 40V23A7 7 0 0 1 21 16H99A7 7 0 0 1 106 23V40Z" /><path className="is-ring" d="M36 8V25M84 8V25" />
    <text x="60" y="35" textAnchor="middle">{new Date().getDate()}</text>
    <g className="drawing" transform="translate(28 43) scale(.64)">{DRAWINGS[kind]}</g>
  </svg>;
}
